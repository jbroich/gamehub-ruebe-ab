import { afterEach, describe, expect, test, vi } from "vitest";
import { LocalServer } from "../solo/local-server.ts";
import type { Screen } from "../src/client/connection.ts";
import type { StartContest } from "../src/server/contest.ts";
import type { MinigameKind } from "../src/server/minigames/minigame.ts";
import {
  observeFrom,
  type SecretiveRules,
} from "../src/server/minigames/observation.ts";
import { createContestStarter } from "../src/server/minigames/starter.ts";
import type { ContestView } from "../src/shared/contest.ts";
import type { ServerMessage } from "../src/shared/messages.ts";
import { createPawn, idle } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { createContests } from "./contests.ts";
import { startGame, type Player } from "./game.ts";

type Word = "salt" | "pepper";

/** Long enough that nobody learns anything before the end of a test. */
const revealStep = 300;

interface WhisperDetails {
  hasWhispered: readonly boolean[];
  words?: readonly (Word | undefined)[];
}

/** Everybody whispers one of two words, and only later they hear all of them. */
function createWhisperRules(
  figureCount: number,
): SecretiveRules<WhisperDetails, { own: string } | undefined> {
  const everybody = Array.from({ length: figureCount }, (_, index) => index);
  const words: (Word | undefined)[] = everybody.map(() => undefined);
  let isOver = false;
  return {
    pawns: everybody.map((position) => createPawn(2 * position, 0)),
    get details() {
      return {
        hasWhispered: words.map((word) => word !== undefined),
        ...(isOver && { words }),
      };
    },
    privateDetailsFor(position) {
      const word = words[position];
      return word && { own: `${position} says ${word}` };
    },
    step(pawns, inputs, step) {
      inputs.forEach(({ jump, shove }, position) => {
        if (jump) words[position] ??= "salt";
        if (shove) words[position] ??= "pepper";
      });
      if (step >= revealStep) isOver = true;
      return [...pawns];
    },
    get isOver() {
      return isOver;
    },
    rank: () => [everybody],
  };
}

const whisper = (kind: MinigameKind) => ({
  id: "whisper",
  kind,
  figureCounts: [2, 3, 4, 5, 6],
  create({ figureCount }: { figureCount: number }) {
    const rules = createWhisperRules(figureCount);
    return {
      rules,
      // Everybody but the first one uses the other word, a bit later.
      createBot: () => (_: unknown, step: number) => ({
        ...idle,
        shove: step === 10,
      }),
    };
  },
});

/** Where the word of somebody appears, if it does. */
function hears(position: number, heard: unknown): boolean {
  return JSON.stringify(heard ?? null).includes(`${position} says`);
}

describe("the frame", () => {
  function start() {
    let now = 0;
    const contest = createContestStarter({ games: [whisper("DUEL")] })({
      request: { kind: "DUEL", figures: [3, 1] },
      contestants: [
        { figure: 3, playerId: undefined },
        { figure: 1, playerId: undefined },
      ],
      random: createRandom(1),
      now,
    });
    while (contest.view.phase !== "PLAYING") contest.advance((now += 100));
    contest.advance(now + 700);
    return contest;
  }

  test("tells everybody only their own secret", () => {
    const contest = start();
    // The first pawn belongs to figure 3.
    expect(contest.privateDetailsFor?.(3)).toEqual({ own: "0 says pepper" });
    expect(contest.privateDetailsFor?.(1)).toEqual({ own: "1 says pepper" });
  });

  test("tells whoever watches nothing at all", () => {
    const contest = start();
    expect(contest.privateDetailsFor?.(0)).toBeUndefined();
    expect(contest.privateDetailsFor?.(2)).toBeUndefined();
    expect(contest.view.details).toEqual({ hasWhispered: [true, true] });
    expect(JSON.stringify(contest.view)).not.toContain("pepper");
  });
});

test("a bot sees what its player would see", () => {
  const rules = createWhisperRules(2);
  const observe = observeFrom(rules, 1);
  rules.step(rules.pawns, [{ ...idle, jump: true }, idle], 1);
  expect(observe()).toEqual({
    details: { hasWhispered: [true, false] },
    privateDetails: undefined,
  });
  rules.step(rules.pawns, [idle, { ...idle, shove: true }], 2);
  expect(observe().privateDetails).toEqual({ own: "1 says pepper" });
});

describe("the server", () => {
  const isAtDuel = ({ playing }: Player) => playing()?.contest !== undefined;

  /**
   * Two fight and two watch. Returns what every page gets from the moment the
   * first fighter whispers, one list for every tick of the server.
   */
  async function playDuel(word: Word) {
    const minigames = createContests().startContest;
    const duels = createContestStarter({ games: [whisper("DUEL")] });
    const startContest: StartContest = (options) =>
      options.request.kind === "DUEL" ? duels(options) : minigames(options);
    const game = await startGame({ players: 4, startContest });
    const pages: Player[] = [];
    for (const player of [1, 2, 3, 4]) pages.push(await game.join(player));
    const [mia] = pages as [Player];
    await mia.sees({ canStart: true });
    mia.send({ type: "START" });
    await Promise.all(pages.map((page) => page.sees({ name: "PLAYING" })));
    await game.playUntil(
      pages,
      () => isAtDuel(mia),
      ({ options }) => options[0] ?? "PASS",
    );
    const phase = () => mia.playing()?.contest?.phase;
    while (phase() !== "PLAYING") {
      game.pass(0.1);
      await mia.sync();
    }
    const figures = mia.playing()?.contest?.figures ?? [];
    const pageOf = (figure: number) => pages[figure] as Player;
    const fighters = figures.map(pageOf);
    const onlookers = pages.filter((page) => !fighters.includes(page));
    const [whisperer, listener] = fighters as [Player, Player];

    const ticks = new Map(pages.map((page) => [page, [] as unknown[][]]));
    const snapshot = whisperer.received.findLast(
      (message) => message.type === "SNAPSHOT",
    );
    const step = (snapshot?.step ?? 0) + 4;
    whisperer.send({
      type: "INPUT",
      step,
      seenStep: step - 4,
      x: 0,
      z: 0,
      jump: word === "salt",
      shove: word === "pepper",
    });
    await whisperer.sync();
    for (let tick = 0; tick < 60; tick++) {
      const before = pages.map(({ received }) => received.length);
      game.pass(0.01);
      await Promise.all(pages.map((page) => page.sync()));
      pages.forEach((page, index) => {
        const news = page.received.slice(before[index]);
        // The signs of life follow the real clock.
        ticks.get(page)?.push(news.filter(({ type }) => type !== "ALIVE"));
      });
    }
    const all = [whisperer, listener, ...onlookers];
    return {
      received: all.map(({ received }) => received),
      ticks: all.map((page) => ticks.get(page)),
      views: all.map(({ playing }) => playing()?.contest),
    };
  }

  test("sends a secret to one page, and the others cannot tell", async () => {
    const [salty, peppery] = [await playDuel("salt"), await playDuel("pepper")];
    expect(salty.received).toHaveLength(4);
    const [own, ...others] = salty.received;
    expect(hears(0, own)).toBe(true);
    expect(JSON.stringify(own)).toContain("0 says salt");
    for (const received of others) {
      expect(received.length).toBeGreaterThan(20);
      expect(hears(0, received)).toBe(false);
      expect(JSON.stringify(received)).not.toMatch(/salt|privateDetails/);
    }
    // Everybody may know that something was said.
    for (const view of salty.views) {
      expect(view?.details).toEqual({ hasWhispered: [true, false] });
    }
    // What it was changes no message to the others, and not when it comes. The
    // own page is the proof that this comparison would notice.
    expect(peppery.ticks[0]).not.toEqual(salty.ticks[0]);
    for (const page of [1, 2, 3]) {
      expect(peppery.ticks[page]).toEqual(salty.ticks[page]);
    }
  });

  test("sends it as soon as everything else", async () => {
    const { ticks } = await playDuel("salt");
    const tickOf = (page: number, text: string) =>
      ticks[page]?.findIndex((news) => JSON.stringify(news).includes(text));
    expect(tickOf(0, "0 says salt")).toBeGreaterThan(0);
    expect(tickOf(0, "0 says salt")).toBe(tickOf(1, "[true,false]"));
  });
});

test("a secret alone is no message for anybody else", async () => {
  // Nothing public changes in this game, only the mood of a single player.
  let mood = 0;
  const { startContest } = createContests("MINIGAME");
  const game = await startGame({
    startContest: (options) =>
      Object.assign(startContest(options), {
        privateDetailsFor: (figure: number) =>
          figure === 0 ? { mood } : undefined,
      }),
  });
  const mia = await game.join(1);
  const jonas = await game.join(2);
  await mia.sees({ canStart: true });
  mia.send({ type: "START" });
  await mia.sees({ name: "PLAYING" });
  await game.playUntil(
    [mia, jonas],
    () => mia.playing()?.contest !== undefined,
  );
  game.pass(0.2);
  await Promise.all([mia.sync(), jonas.sync()]);
  const viewsOf = ({ received }: Player) =>
    received.filter(({ type }: ServerMessage) => type === "VIEW").length;
  const before = [viewsOf(mia), viewsOf(jonas)] as const;
  for (; mood < 10; mood++) {
    game.pass(0.01);
    await Promise.all([mia.sync(), jonas.sync()]);
  }
  expect(viewsOf(mia) - before[0]).toBeGreaterThan(8);
  expect(viewsOf(jonas)).toBe(before[1]);
});

describe("the solo version", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  test("shows the own secret, and no other one", () => {
    vi.useFakeTimers({
      toFake: ["setInterval", "clearInterval", "performance"],
    });
    const seen: ContestView[] = [];
    const server = new LocalServer(
      4,
      (screen: Screen) => {
        if (screen.name !== "GAME") return;
        const { phase } = screen.view;
        if (phase.name === "PLAYING" && phase.contest) seen.push(phase.contest);
      },
      createContestStarter({ games: [whisper("EVERYONE")] }),
    );
    server.onSnapshot(({ step }) => {
      const wish = { step: step + 1, seenStep: step, x: 0, z: 0 };
      server.send({ type: "INPUT", ...wish, jump: true, shove: false });
    });
    server.send({ type: "START" });
    for (let second = 0; second < 900 && !hears(0, seen); second++) {
      vi.advanceTimersByTime(1000);
    }
    vi.advanceTimersByTime(2000);
    server.stop();
    // Now and then a duel comes first or last. There the player may be the second
    // one, or only watch.
    const last = seen.findLast(({ privateDetails }) => privateDetails);
    const own = last?.figures.indexOf(0) ?? -1;
    expect(last).toMatchObject({
      details: { hasWhispered: last?.figures.map(() => true) },
      privateDetails: { own: `${own} says salt` },
    });
    for (const contest of seen) {
      const own = contest.figures.indexOf(0);
      const heard = contest.figures.flatMap((_, position) =>
        hears(position, contest) ? [position] : [],
      );
      expect(heard).toEqual(contest.privateDetails ? [own] : []);
    }
  });
});
