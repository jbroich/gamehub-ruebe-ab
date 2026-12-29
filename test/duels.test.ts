import { describe, expect, test } from "vitest";
import type { StartContest } from "../src/server/contest.ts";
import { Match } from "../src/server/match.ts";
import { minigames } from "../src/server/minigames/list.ts";
import { createContestStarter } from "../src/server/minigames/starter.ts";
import { watchMs, type BoardEvent } from "../src/shared/board.ts";
import type { ServerMessage } from "../src/shared/messages.ts";
import type { MarketBellDetails } from "../src/shared/minigames/market-bell.ts";
import { createRandom } from "../src/shared/random.ts";
import { createContests } from "./contests.ts";
import { range } from "./duel.ts";
import { startGame, type Player } from "./game.ts";

/** Whole sessions take a while on a busy computer. */
const duels = minigames.filter(({ kind }) => kind === "DUEL");

/** Real duels, but everything for the whole round ends at once. */
function startOnlyDuels(games = duels): StartContest {
  const startDuel = createContestStarter({ games });
  const { startContest } = createContests();
  return (options) =>
    options.request.kind === "DUEL"
      ? startDuel(options)
      : startContest(options);
}

test("Häcksler is no duel anymore", () => {
  expect(duels.map(({ id }) => id)).toEqual(
    expect.arrayContaining(["pallet-sumo", "market-bell"]),
  );
  const start = createContestStarter();
  const random = createRandom(1);
  const drawn = range(20).map(
    () =>
      start({
        request: { kind: "DUEL", figures: [3, 1] },
        contestants: [3, 1].map((figure) => ({ figure, playerId: undefined })),
        random,
        now: 0,
      }).view,
  );
  for (const { game, figures } of drawn) {
    expect(duels.map(({ id }) => id)).toContain(game);
    // Whoever challenges somebody comes first, and therefore stands on the left.
    expect(figures).toEqual([3, 1]);
  }
});

test("a duel is long enough to be one, but the board goes on soon", () => {
  const lengths: number[] = [];
  for (const seed of range(60)) {
    let now = 0;
    const match = new Match({
      playerIds: [undefined, undefined, undefined, undefined],
      rounds: 8,
      random: createRandom(seed),
      startContest: startOnlyDuels(),
      pace: 1,
      now,
    });
    let startedAt: number | undefined;
    while (!match.standings) {
      match.advance((now += 50));
      for (const { type } of match.takeEvents()) {
        if (type === "DUEL_STARTED") startedAt = now;
        const isDecided = type === "DUEL_WON" || type === "DUEL_DRAWN";
        if (!isDecided || startedAt === undefined) continue;
        lengths.push(now - startedAt);
        startedAt = undefined;
      }
    }
  }
  expect(lengths.length).toBeGreaterThan(50);
  const average = lengths.reduce((sum, one) => sum + one, 0) / lengths.length;
  // With the explanation, the countdown and the result.
  expect(average).toBeGreaterThan(30_000);
  expect(average).toBeLessThan(50_000);
  expect(Math.max(...lengths)).toBeLessThan(75_000);
  // Also with what the board shows afterwards, until the next one has the turn.
  expect(average + watchMs.DUEL_WON).toBeLessThan(53_000);
});

describe("a session in which two people fight", () => {
  const viewsOf = ({ received }: Player) =>
    received.filter((message) => message.type === "VIEW");
  const eventsOf = (page: Player): BoardEvent[] =>
    viewsOf(page).flatMap(({ events }) => events);

  /** Until the first duel between two people is over. Everybody challenges. */
  async function playDuel(id: string) {
    const games = duels.filter((game) => game.id === id);
    const game = await startGame({
      players: 4,
      seed: 2,
      startContest: startOnlyDuels(games),
    });
    const pages: Player[] = [];
    for (const player of [1, 2, 3, 4]) pages.push(await game.join(player));
    const [mia] = pages as [Player];
    await mia.sees({ canStart: true });
    mia.send({ type: "START" });
    await Promise.all(pages.map((page) => page.sees({ name: "PLAYING" })));
    const isAtDuel = () => mia.playing()?.contest !== undefined;
    await game.playUntil(
      pages,
      isAtDuel,
      ({ options }) => options[0] ?? "PASS",
    );
    const figures = mia.playing()?.contest?.figures ?? [];
    const isOver = () => mia.playing()?.contest === undefined;
    for (const figure of figures) {
      pages[figure]?.send({ type: "READY" });
      await pages[figure]?.sync();
    }
    return { ...game, pages, mia, figures, isOver };
  }

  /** One key of a player in every step, as long as the contest runs. */
  function press(
    page: Player,
    step: number,
    keys: { shove: boolean; x: number },
  ) {
    const { x, shove } = keys;
    page.send({
      type: "INPUT",
      step,
      seenStep: step,
      x,
      z: 0,
      jump: false,
      shove,
    });
  }

  test("in Palettensumo, and whoever does nothing pays", async () => {
    const { pages, figures, isOver, pass } = await playDuel("pallet-sumo");
    expect(figures).toHaveLength(2);
    const [fighter] = figures.map((figure) => pages[figure]);
    if (!fighter) throw new Error("Nobody fights");
    const latestStep = () =>
      fighter.received.findLast((message) => message.type === "SNAPSHOT")
        ?.step ?? 0;
    const details = () => fighter.playing()?.contest?.details;
    for (let count = 0; !isOver(); count++) {
      expect(count).toBeLessThan(2400);
      // Whoever is on the pallet alone just waits in the middle.
      const snapshot = fighter.received.findLast(
        (message) => message.type === "SNAPSHOT",
      );
      const [own, other] = snapshot?.pawns ?? [];
      const x =
        own && other && other[1] >= 0 ? Math.sign(other[0] - own[0]) : 0;
      const wish = other && other[1] >= 0 ? x : -Math.sign(own?.[0] ?? 0);
      // The server only takes so many messages in real time, and here, a duel
      // takes no time at all. So nobody plays on during the ranking.
      if (fighter.playing()?.contest?.phase !== "RANKING") {
        press(fighter, latestStep() + 2, { x: wish, shove: count % 3 === 0 });
      }
      await fighter.sync();
      pass(1 / 30);
      await Promise.all(pages.map((page) => page.sync()));
      if (details()) expect(details()).toHaveProperty("falls");
    }
    for (const page of pages) {
      const won = eventsOf(page).find(({ type }) => type === "DUEL_WON");
      expect(won).toMatchObject({ winner: figures[0], loser: figures[1] });
      // Everybody has seen both of them, also who only watches.
      const snapshots = page.received.filter(({ type }) => type === "SNAPSHOT");
      expect(snapshots.length).toBeGreaterThan(60);
    }
  });

  test("in Marktglocke, and no page hears the bell before it rings", async () => {
    const { pages, figures, isOver, pass } = await playDuel("market-bell");
    const countdownSteps = pages[0]?.playing()?.contest?.countdownSteps ?? NaN;
    while (!isOver()) {
      // Every tick counts, like on the real server.
      for (let tick = 0; tick < 10; tick++) pass(0.01);
      await Promise.all(pages.map((page) => page.sync()));
    }
    for (const page of pages) {
      let shownStep = 0;
      let known = 0;
      const check = (message: ServerMessage) => {
        if (message.type === "SNAPSHOT") shownStep = message.step;
        if (message.type !== "VIEW" || message.view.phase.name !== "PLAYING") {
          return;
        }
        const { log = [] } =
          (message.view.phase.contest?.details as MarketBellDetails) ?? {};
        for (const { step } of log.slice(known)) {
          // It comes in time, before the pawns of the same step, but not earlier.
          expect(step + countdownSteps).toBeGreaterThan(shownStep);
          expect(step + countdownSteps).toBeLessThanOrEqual(shownStep + 3);
        }
        known = Math.max(known, log.length);
      };
      page.received.forEach(check);
      expect(known).toBeGreaterThan(2);
      // Nobody strikes, so it is a lot. Somebody wins anyway.
      const won = eventsOf(page).find(({ type }) => type === "DUEL_WON");
      expect(won).toBeDefined();
      if (won?.type !== "DUEL_WON") continue;
      expect([won.winner, won.loser].sort()).toEqual([...figures].sort());
    }
  });
});
