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
  mia.send({ type: "SET_TEMPO", tempo: "BRISK" });
  mia.send({ type: "START" });
  await Promise.all(pages.map((page) => page.sees({ name: "PLAYING" })));
  // Nobody has to read what it is about.
  for (const page of pages) page.send({ type: "READY" });
  await Promise.all(pages.map((page) => page.sync()));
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

/** Fails if the page was asked anything during the turn of somebody else. */
function checkTurns(page: Player): void {
  let questionCount = 0;
  for (const { view } of viewsOf(page)) {
    const board = boardIn(view);
    if (!board) continue;
    const isAsked = board.decision !== undefined;
    const hasTurn = board.turn?.figure === board.you;
    expect(isAsked).toBe(hasTurn && board.turn?.deciding !== undefined);
    if (isAsked) questionCount++;
  }
  expect(questionCount).toBeGreaterThan(0);
  // The identifiers of the hub are nobody's business.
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
      checkTurns(page);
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
  const isAsked = (page: Player) => () =>
    page.playing()?.board.decision !== undefined;

  test("that is refused changes nothing", async () => {
    const { mia, jonas, playUntil } = await startPlaying();
    await playUntil([mia], isAsked(mia));
    const before = structuredClone(mia.view());
    const options = mia.playing()?.board.decision?.options;
    mia.send({ type: "DECIDE", kind: "DIE", choice: 7 });
    mia.send({ type: "DECIDE", kind: "DIE", choice: "PASS" });
    mia.send({ type: "DECIDE", kind: "TURF", choice: Number(options?.[0]) });
    // It is not the turn of Jonas.
    jonas.send({ type: "DECIDE", kind: "DIE", choice: Number(options?.[0]) });
    await jonas.sync();
    await mia.sync();
    expect(mia.view()).toEqual(before);
    expect(mia.socket.readyState).toBe(mia.socket.OPEN);
    expect(jonas.socket.readyState).toBe(jonas.socket.OPEN);
    mia.decide();
    await mia.sync();
    expect(mia.playing()?.board.decision).toBeUndefined();
    await jonas.sync();
    // Jonas sees what Mia has decided.
    const picked = Math.max(...(options ?? []).map(Number));
    expect(jonas.playing()?.board.turn).toMatchObject({
      figure: 0,
      dice: options,
      picked,
    });
  });

  test("of someone who leaves during their turn is up to a bot", async () => {
    const { mia, jonas, join, pass, playUntil } = await startPlaying();
    await playUntil([mia], isAsked(jonas));
    jonas.disconnect();
    await playUntil([mia], () => mia.view()?.players[1]?.present === false);
    // The bot takes a moment to think, but far less than the time is.
    await mia.sees({ board: { phase: "ROLL", turn: { figure: 1 } } });
    for (let count = 0; count < 13; count++) pass(0.1);
    await mia.sees({ board: { phase: "WALK", turn: { figure: 1 } } });

    // Now Jonas would be the first one.
    const round = () => mia.playing()?.board.round;
    await playUntil([mia], () => round() === 2);
    const returned = await join(2, { cookie: jonas.cookie });
    await returned.sees({ name: "PLAYING", board: { phase: "ROLL" } });
    await playUntil([mia], isAsked(returned));
    for (let count = 0; count < 50; count++) pass(0.1);
    await returned.sync();
    // Nobody decided in their place, although a bot would have by now.
    expect(returned.playing()?.board.decision?.kind).toBe("DIE");
    returned.decide();
    await returned.sees({ board: { phase: "WALK", turn: { figure: 1 } } });
  });
});

test("a page that opens later starts without old events", async () => {
  const { mia, jonas, join, playUntil } = await startPlaying();
  const isInTheMiddle = () => mia.playing()?.board.turn?.figure === 2;
  await playUntil([mia, jonas], isInTheMiddle);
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
  // All steps follow from the choice of Mia.
  await playUntil([mia], () => mia.playing()?.board.decision !== undefined);
  // Pages learn every 100 ms what happened, but now it happens in between.
  pass(0.05);
  mia.decide();
  await mia.sync();
  for (let count = 0; count < 25; count++) {
    pass(0.05);
    const { received } = await join(1, { cookie: mia.cookie });
    expect(received[0]).toMatchObject({ type: "VIEW", events: [] });
  }
  // What the others have seen meanwhile comes along, but only once.
  const [first, ...others] = viewsOf(await join(1, { cookie: mia.cookie }));
  const seen = viewsOf(mia).flatMap(({ events }) => events);
  expect(seen.length).toBeGreaterThan(5);
  expect(first?.past).toEqual(seen);
  expect(others.every(({ past }) => past === undefined)).toBe(true);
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
