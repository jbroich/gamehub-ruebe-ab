import { describe, expect, test, vi } from "vitest";
import type { View } from "../src/shared/messages.ts";
import { startGame } from "./game.ts";
import { startLocalSession } from "./local.ts";

describe("the waiting room", () => {
  test("only the host may start, once two players are there", async () => {
    const { join } = await startGame();
    const mia = await join(1);
    await mia.sees({ name: "WAITING", inCharge: true, canStart: false });
    const jonas = await join(2);
    await mia.sees({ canStart: true });
    await jonas.sees({ inCharge: false, canStart: false });
    jonas.send({ type: "START" });
    await jonas.sync();
    await jonas.sees({ name: "WAITING" });
    mia.send({ type: "START" });
    await jonas.sees({ name: "PLAYING" });
  });

  test("the others may start after the host was gone for a minute", async () => {
    const { join, pass } = await startGame({ players: 3 });
    const jonas = await join(2);
    await join(3);
    pass(59);
    await jonas.sees({ inCharge: false });
    pass(1);
    await jonas.sees({ inCharge: true, canStart: true });
  });

  test("a reload does not look like leaving", () => {
    const { session, pass } = startLocalSession();
    const isJonasPresent = () => session.viewFor("Mia").players[1]?.present;
    session.disconnect("Jonas");
    pass(4.9);
    expect(isJonasPresent()).toBe(true);
    pass(0.1);
    expect(isJonasPresent()).toBe(false);
    session.connect("Jonas");
    expect(isJonasPresent()).toBe(true);
  });
});

describe("the figures", () => {
  const figuresIn = ({ players }: View) => players.map(({ figure }) => figure);

  test("can only be picked once, and changed until the start", async () => {
    const { join } = await startGame();
    const mia = await join(1);
    const jonas = await join(2);
    mia.send({ type: "PICK_FIGURE", figure: 2 });
    await jonas.seesPlayers([{ figure: 2 }, {}]);
    jonas.send({ type: "PICK_FIGURE", figure: 2 });
    jonas.send({ type: "PICK_FIGURE", figure: 0 });
    await mia.seesPlayers([{ figure: 2 }, { figure: 0 }]);
    mia.send({ type: "PICK_FIGURE", figure: 3 });
    jonas.send({ type: "PICK_FIGURE", figure: 2 });
    await mia.seesPlayers([{ figure: 3 }, { figure: 2 }]);

    mia.send({ type: "START" });
    await jonas.sees({ name: "PLAYING", board: { you: 2 } });
    jonas.send({ type: "PICK_FIGURE", figure: 0 });
    await jonas.sync();
    await jonas.seesPlayers([
      { name: "Mia", figure: 3, bot: false },
      { name: "Jonas", figure: 2, bot: false },
      { name: "Knarz", figure: 0, bot: true },
      { name: "Zunder", figure: 1, bot: true },
    ]);
  });

  test("that are left go to those who did not pick and to bots", () => {
    const firstChoices = new Set<number | undefined>();
    for (let seed = 0; seed < 20; seed++) {
      const { session } = startLocalSession({ players: 3, seed });
      session.pickFigure("Lena", 1);
      const waiting = session.viewFor("Mia");
      expect(figuresIn(waiting)).toEqual([undefined, undefined, 1, undefined]);
      expect(waiting.players.map(({ bot }) => bot)).toEqual([
        false,
        false,
        false,
        true,
      ]);
      session.start("Mia");
      const figures = figuresIn(session.viewFor("Mia"));
      expect(figures[2]).toBe(1);
      expect(figures.toSorted()).toEqual([0, 1, 2, 3]);
      firstChoices.add(figures[0]);
    }
    expect(firstChoices.size).toBe(3);
  });
});

describe("the number of rounds", () => {
  test("is 8, unless the host decides otherwise", async () => {
    const { join } = await startGame();
    const mia = await join(1);
    const jonas = await join(2);
    await jonas.sees({ rounds: 8 });
    jonas.send({ type: "SET_ROUNDS", rounds: 12 });
    await jonas.sync();
    mia.send({ type: "SET_ROUNDS", rounds: 5 });
    await jonas.sees({ rounds: 5 });
    mia.send({ type: "START" });
    await jonas.sees({ name: "PLAYING", board: { round: 1, rounds: 5 } });
    mia.send({ type: "SET_ROUNDS", rounds: 12 });
    await mia.sync();
    await mia.sees({ board: { rounds: 5 } });
  });
});

describe("the game is aborted", () => {
  test("if a single player waited for two minutes", async () => {
    const { join, pass, hub } = await startGame();
    const mia = await join(1);
    pass(119);
    await mia.sees({ name: "WAITING" });
    pass(1);
    await mia.sees({ name: "ABORTED" });
    await vi.waitFor(() =>
      expect(hub.results).toMatchObject([{ outcome: "ABORTED" }]),
    );
  });

  test("if nobody was there for a minute", async () => {
    const { pass, hub } = await startGame();
    pass(59);
    pass(1);
    await vi.waitFor(() =>
      expect(hub.results).toMatchObject([{ outcome: "ABORTED" }]),
    );
  });

  test("if the hub ends the session, without a result", async () => {
    const { join, hub } = await startGame();
    const mia = await join(1);
    hub.action = "SHUTDOWN";
    await mia.sees({ name: "ABORTED" });
    expect(hub.results).toEqual([]);
  });
});
