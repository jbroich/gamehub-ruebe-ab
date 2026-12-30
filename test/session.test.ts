import { describe, expect, test, vi } from "vitest";
import { gang } from "../src/shared/gang.ts";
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

  test("whoever came alone may start at once, and gets a result", () => {
    const { phaseFor, playToTheEnd, results, session } = startLocalSession({
      players: 1,
    });
    expect(phaseFor("Mia", "WAITING").canStart).toBe(true);
    expect(session.start("Mia")).toBe(true);
    playToTheEnd();
    expect(results).toMatchObject([
      { outcome: "COMPLETED", players: [{ playerId: "Mia" }] },
    ]);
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

describe("the characters", () => {
  const charactersIn = ({ players }: View) =>
    players.map(({ character }) => character);

  test("can only be picked once, and changed until the start", async () => {
    const { join } = await startGame();
    const mia = await join(1);
    const jonas = await join(2);
    mia.send({ type: "PICK_CHARACTER", character: 2 });
    await jonas.seesPlayers([{ character: 2 }, {}]);
    jonas.send({ type: "PICK_CHARACTER", character: 2 });
    jonas.send({ type: "PICK_CHARACTER", character: 0 });
    await mia.seesPlayers([{ character: 2 }, { character: 0 }]);
    mia.send({ type: "PICK_CHARACTER", character: 5 });
    jonas.send({ type: "PICK_CHARACTER", character: 2 });
    await mia.seesPlayers([{ character: 5 }, { character: 2 }]);
    // Who sits where is only known once the game runs.
    for (const player of mia.view()?.players ?? []) {
      expect(player).not.toHaveProperty("figure");
    }

    mia.send({ type: "START" });
    await jonas.sees({ name: "PLAYING", board: { you: 1 } });
    jonas.send({ type: "PICK_CHARACTER", character: 0 });
    await jonas.sync();
    await jonas.seesPlayers([
      { name: "Mia", figure: 0, character: 5, bot: false },
      { name: "Jonas", figure: 1, character: 2, bot: false },
    ]);
  });

  test("that are left go to those who did not pick and to bots", () => {
    const firstChoices = new Set<number | undefined>();
    const botChoices = new Set<number | undefined>();
    for (let seed = 0; seed < 40; seed++) {
      const { session } = startLocalSession({ players: 3, seed });
      session.pickCharacter("Lena", 4);
      const waiting = session.viewFor("Mia");
      expect(charactersIn(waiting)).toEqual([
        undefined,
        undefined,
        4,
        undefined,
      ]);
      session.start("Mia");
      const characters = charactersIn(session.viewFor("Mia"));
      expect(characters[2]).toBe(4);
      expect(new Set(characters).size).toBe(4);
      firstChoices.add(characters[0]);
      botChoices.add(characters[3]);
    }
    expect(firstChoices).toEqual(new Set([0, 1, 2, 3, 5]));
    expect(botChoices).toEqual(new Set([0, 1, 2, 3, 5]));
  });
});

test("bots fill up to four figures, or to six", () => {
  for (const { players, bots } of [
    { players: 1, bots: 3 },
    { players: 2, bots: 2 },
    { players: 3, bots: 1 },
    { players: 4, bots: 0 },
    { players: 5, bots: 1 },
    { players: 6, bots: 0 },
  ]) {
    const { session, phaseFor } = startLocalSession({ players });
    const everybody = [
      ...Array.from({ length: players }, () => false),
      ...Array.from({ length: bots }, () => true),
    ];
    // Somebody else than the host, if there is anybody.
    const viewer = players > 1 ? "Jonas" : "Mia";
    const isBot = () => session.viewFor(viewer).players.map(({ bot }) => bot);
    expect(isBot()).toEqual(everybody);
    session.start("Mia");
    expect(isBot()).toEqual(everybody);
    const seated = session.viewFor(viewer).players;
    expect(seated.map(({ figure }) => figure)).toEqual([...seated.keys()]);
    for (const { bot, name, character = NaN } of seated) {
      if (bot) expect(name).toBe(gang[character]?.name);
    }
    const { board } = phaseFor(viewer, "PLAYING");
    expect(board.figures).toHaveLength(everybody.length);
    expect(board.you).toBe(players > 1 ? 1 : 0);
  }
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

test("the tempo is easy, unless the host decides otherwise", async () => {
  const { join } = await startGame();
  const mia = await join(1);
  const jonas = await join(2);
  await jonas.sees({ tempo: "EASY" });
  jonas.send({ type: "SET_TEMPO", tempo: "BRISK" });
  await jonas.sync();
  mia.send({ type: "SET_TEMPO", tempo: "NORMAL" });
  await jonas.sees({ tempo: "NORMAL" });
  mia.send({ type: "START" });
  await jonas.sees({ name: "PLAYING", board: { tempo: "NORMAL" } });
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
