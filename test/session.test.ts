import { describe, expect, test, vi } from "vitest";
import { Session } from "../src/server/session.ts";
import { startGame } from "./game.ts";

describe("the waiting room", () => {
  test("only the host may start, once two players are there", async () => {
    const { join } = await startGame();
    const mia = await join(1);
    await mia.sees({ name: "WAITING", inCharge: true, canStart: false });
    const jonas = await join(2);
    await mia.sees({ canStart: true });
    await jonas.sees({ inCharge: false, canStart: false });
    jonas.send({ type: "START" });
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
    // Without a network, because only the time in between matters here.
    let now = 0;
    const session = new Session({
      participants: ["Mia", "Jonas"].map((displayName, position) => ({
        playerId: displayName,
        displayName,
        host: position === 0,
      })),
      now: () => now,
      onResult: () => {},
    });
    const isJonasPresent = () => session.viewFor("Mia").players[1]?.present;
    session.join("Jonas");
    session.connect("Jonas");
    session.disconnect("Jonas");
    now = 4999;
    expect(isJonasPresent()).toBe(true);
    now = 5000;
    expect(isJonasPresent()).toBe(false);
    session.connect("Jonas");
    expect(isJonasPresent()).toBe(true);
  });
});

describe("the result", () => {
  test("names every participant, also those who never came", async () => {
    const { join, pass, hub } = await startGame({ players: 3 });
    const mia = await join(1);
    await join(2);
    await mia.sees({ canStart: true });
    mia.send({ type: "START" });
    await mia.sees({ name: "PLAYING" });
    pass(20);
    await mia.sees({ name: "FINISHED" });
    await vi.waitFor(() =>
      expect(hub.results).toEqual([
        {
          outcome: "COMPLETED",
          players: [
            { playerId: "p_Mia", placement: 1, score: 0, finished: true },
            { playerId: "p_Jonas", placement: 1, score: 0, finished: true },
            { playerId: "p_Lena", placement: 3, score: 0, finished: false },
          ],
        },
      ]),
    );
  });

  test("is delivered after an outage of the hub", async () => {
    const { join, pass, hub } = await startGame();
    const mia = await join(1);
    await join(2);
    await mia.sees({ canStart: true });
    mia.send({ type: "START" });
    await mia.sees({ name: "PLAYING" });
    hub.available = false;
    pass(20);
    await mia.sees({ name: "FINISHED" });
    expect(hub.results).toEqual([]);
    hub.available = true;
    await vi.waitFor(() => expect(hub.results).toHaveLength(1), {
      timeout: 4000,
    });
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
