import { describe, expect, test, vi } from "vitest";
import type { BoardEvent } from "../src/shared/board.ts";
import type { ServerMessage, View } from "../src/shared/messages.ts";
import { createContests } from "./contests.ts";
import { startGame, type Player } from "./game.ts";
import { Ledger } from "./ledger.ts";

type Options = Parameters<typeof startGame>[0];

/** Everyone has joined, and the first round has begun. */
async function startPlaying({ players = 2, ...options }: Options = {}) {
  const game = await startGame({ players, ...options });
  const pages: Player[] = [];
  for (let player = 1; player <= players; player++) {
    pages.push(await game.join(player));
  }
  const [mia, jonas] = pages;
  if (!mia || !jonas) throw new Error("At least two have to play");
  await mia.sees({ canStart: true });
  mia.send({ type: "SET_ROUNDS", rounds: 5 });
  mia.send({ type: "START" });
  await Promise.all(pages.map((page) => page.sees({ name: "PLAYING" })));
  return { ...game, pages, mia, jonas };
}

const isFinished = (page: Player) => () =>
  page.view()?.phase.name === "FINISHED";

function viewsOf({ received }: Player) {
  return received.filter((message) => message.type === "VIEW");
}

function boardIn(view: View) {
  return "board" in view.phase ? view.phase.board : undefined;
}

/** Fails if the events do not explain everything that changes on the page. */
function checkEvents(page: Player): BoardEvent[] {
  const [first, ...others] = viewsOf(page).filter(({ view }) => boardIn(view));
  const start = first && boardIn(first.view);
  if (!start) throw new Error("The page never saw a board");
  const ledger = new Ledger(start);
  for (const { view, events } of others) {
    for (const event of events) ledger.add(event);
    const board = boardIn(view);
    if (!board) throw new Error("The board disappeared");
    expect(ledger.pads).toEqual(board.figures.map(({ pad }) => pad));
    expect(ledger.cash).toEqual(board.figures.map(({ cash }) => cash));
    expect([...ledger.turfs].toSorted()).toEqual(
      board.turfs.map(({ pad, owner }) => [pad, owner]).toSorted(),
    );
  }
  return viewsOf(page).flatMap(({ events }) => events);
}

/** Fails if the page learned anything its player must not know. */
function checkSecrecy(page: Player): void {
  let rolledCount = 0;
  for (const { view, events } of viewsOf(page)) {
    rolledCount += events.filter(({ type }) => type === "ROLLED").length;
    const board = boardIn(view);
    if (board?.phase !== "ROLL") continue;
    // The rolls of this round are not among them.
    const earlierRolls = board.figures.length * (board.round - 1);
    expect(rolledCount).toBeLessThanOrEqual(earlierRolls);
    const others = board.figures.filter((_, figure) => figure !== board.you);
    for (const other of others) expect(other).not.toHaveProperty("picked");
    if (board.figures[board.you]?.deciding) continue;
    expect(board).not.toHaveProperty("decision");
  }
  // The identifiers of the hub are nobody's business either.
  expect(JSON.stringify(page.received)).not.toContain("p_");
}

describe("a complete session", () => {
  test.each([
    { players: 2, bots: 2 },
    { players: 3, bots: 1 },
    { players: 4, bots: 0 },
    { players: 5, bots: 1 },
    { players: 6, bots: 0 },
  ])("with $players players and $bots bots", async ({ players, bots }) => {
    const { pages, mia, hub, playUntil } = await startPlaying({ players });
    await playUntil(pages, isFinished(mia));

    const [events] = pages.map(checkEvents);
    expect(events?.at(-1)?.type).toBe("FINISHED");
    for (const type of ["ROUND_STARTED", "MINIGAME_STARTED"]) {
      expect(events?.filter((event) => event.type === type)).toHaveLength(5);
    }
    for (const page of pages) {
      expect(viewsOf(page).flatMap((message) => message.events)).toEqual(
        events,
      );
      checkSecrecy(page);
      const { phase, players: gang } = page.view() ?? {};
      if (phase?.name !== "FINISHED") throw new Error("Not everyone is done");
      expect(phase.ranking).toHaveLength(players + bots);
      expect(gang?.filter(({ bot }) => bot)).toHaveLength(bots);
    }
    await vi.waitFor(() => expect(hub.results).toHaveLength(1));
    const [result] = hub.results as { players: object[] }[];
    expect(result).toMatchObject({ outcome: "COMPLETED" });
    expect(result?.players).toHaveLength(players);
  });

  test("delivers its result after an outage of the hub", async () => {
    const { startContest } = createContests();
    const { pages, mia, hub, playUntil } = await startPlaying({ startContest });
    hub.available = false;
    await playUntil(pages, isFinished(mia));
    expect(hub.results).toEqual([]);
    hub.available = true;
    await vi.waitFor(() => expect(hub.results).toHaveLength(1), {
      timeout: 4000,
    });
  });
});

describe("a decision", () => {
  test("that is refused changes nothing", async () => {
    const { mia, jonas } = await startPlaying();
    const before = structuredClone(mia.view());
    const options = mia.playing()?.board.decision?.options;
    mia.send({ type: "DECIDE", kind: "DIE", choice: 7 });
    mia.send({ type: "DECIDE", kind: "DIE", choice: "PASS" });
    mia.send({ type: "DECIDE", kind: "TURF", choice: Number(options?.[0]) });
    await mia.sync();
    expect(mia.view()).toEqual(before);
    expect(mia.socket.readyState).toBe(mia.socket.OPEN);
    mia.decide();
    await mia.sync();
    expect(mia.playing()?.board.decision).toBeUndefined();
    await jonas.sync();
    // Jonas learns that Mia has decided, but not what.
    const { board } = jonas.playing() ?? {};
    const own = mia.playing()?.board.you ?? NaN;
    expect(board?.figures[own]).toEqual({ pad: 0, cash: 10, stepsLeft: 0 });
  });

  test("of someone who is away is up to a bot until they return", async () => {
    const { mia, jonas, join, pass, playUntil } = await startPlaying();
    jonas.disconnect();
    const isAway = () => mia.view()?.players[1]?.present === false;
    await playUntil([mia], isAway);
    // Mia has decided and the bots, too. Everyone only waited for Jonas.
    await mia.sees({ board: { phase: "ROLL" } });
    for (let count = 0; count < 25; count++) pass(0.1);
    await mia.sees({ board: { phase: "WALK" } });

    const round = () => mia.playing()?.board.round;
    await playUntil([mia], () => round() === 2);
    const returned = await join(2, { cookie: jonas.cookie });
    await returned.sees({ name: "PLAYING", board: { phase: "ROLL" } });
    mia.decide();
    await mia.sync();
    for (let count = 0; count < 150; count++) pass(0.1);
    await returned.sync();
    // Nobody decided in their place, although a bot would have by now.
    expect(returned.playing()?.board.decision?.kind).toBe("DIE");
    returned.decide();
    await returned.sees({ board: { phase: "WALK" } });
  });
});

test("a page that opens later starts without old events", async () => {
  const { mia, jonas, join, playUntil } = await startPlaying();
  const isWalking = () => mia.playing()?.board.phase === "PADS";
  await playUntil([mia, jonas], isWalking);
  jonas.disconnect();
  const reloaded = await join(2, { cookie: jonas.cookie });
  const second = await join(1, { cookie: mia.cookie });
  for (const page of [reloaded, second]) {
    expect(viewsOf(page)[0]?.events).toEqual([]);
  }
  await playUntil([mia, reloaded], isFinished(mia));
  await second.sync();
  const all = checkEvents(mia);
  for (const page of [reloaded, second]) {
    const events = checkEvents(page);
    expect(events.length).toBeGreaterThan(20);
    expect(events).toEqual(all.slice(-events.length));
  }
});

test("a page that opens between two updates misses nothing, either", async () => {
  const { mia, jonas, join, pass, playUntil } = await startPlaying();
  const figures = () => mia.playing()?.board.figures ?? [];
  jonas.decide();
  // Without letting Mia decide, so that all steps follow from their choice.
  while (figures().filter(({ deciding }) => deciding).length > 1) {
    pass(0.1);
    await mia.sync();
  }
  // Pages learn every 100 ms what happened, but now it happens in between.
  pass(0.05);
  mia.decide();
  await mia.sync();
  for (let count = 0; count < 25; count++) {
    pass(0.05);
    const { received } = await join(1, { cookie: mia.cookie });
    expect(received[0]).toMatchObject({ type: "VIEW", events: [] });
  }
  await playUntil([mia, jonas], () => mia.playing()?.board.round === 2);
  expect(checkEvents(mia).length).toBeGreaterThan(20);
});

describe("a contest", () => {
  const snapshotsOf = ({ received }: Player) =>
    received.filter((message) => message.type === "SNAPSHOT");

  test("is known to the page before the first pawns arrive", async () => {
    const { mia, jonas, playUntil } = await startPlaying();
    await playUntil([mia, jonas], isFinished(mia));
    let phase: View["phase"] | undefined;
    let snapshotCount = 0;
    const check = (message: ServerMessage) => {
      if (message.type === "VIEW") ({ phase } = message.view);
      if (message.type !== "SNAPSHOT") return;
      snapshotCount++;
      expect(phase).toMatchObject({ contest: { phase: "PLAYING" } });
    };
    mia.received.forEach(check);
    expect(snapshotCount).toBeGreaterThan(100);
  });

  test("shows a duel to those who only watch", async () => {
    const { contests, startContest } = createContests("DUEL");
    const game = await startPlaying({ players: 6, startContest });
    const { mia, pages, playUntil, pass } = game;
    const isAtDuel = () => mia.playing()?.contest !== undefined;
    // Whoever may challenge someone does.
    await playUntil(pages, isAtDuel, ({ options }) => options[0] ?? "PASS");
    pass(0.1);
    const fighters = mia.playing()?.contest?.figures ?? [];
    expect(fighters).toHaveLength(2);
    for (const page of pages) {
      const before = snapshotsOf(page).length;
      pass(0.1);
      await page.sync();
      const [snapshot] = snapshotsOf(page).slice(before);
      expect(snapshot?.pawns).toHaveLength(2);
    }

    const steps = contests.at(-1)?.room.step ?? NaN;
    for (const page of pages) {
      for (let step = steps + 1; step < steps + 20; step++) {
        const input = { x: 1, z: 0, jump: false, shove: false };
        page.send({ type: "INPUT", step, seenStep: 0, ...input });
      }
      await page.sync();
    }
    pass(0.5);
    const isMoving = contests
      .at(-1)
      ?.room.pawns.map(({ velocityX }) => Boolean(velocityX));
    expect(isMoving).toEqual([true, true]);
    expect(pages.every(({ socket }) => socket.readyState === socket.OPEN)).toBe(
      true,
    );
  });
});
