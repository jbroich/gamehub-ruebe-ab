import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { LocalServer } from "../solo/local-server.ts";
import type { Screen } from "../src/client/connection.ts";

type GameScreen = Extract<Screen, { name: "GAME" }>;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "performance"] });
});
afterEach(() => {
  vi.useRealTimers();
});

test.each([4, 6])(
  "a single person plays a whole game with %i figures",
  (figureCount) => {
    let latest: GameScreen | undefined;
    const server = new LocalServer(figureCount, (screen) => {
      if (screen.name === "GAME") latest = screen;
    });
    server.send({ type: "SET_ROUNDS", rounds: 5 });
    server.send({ type: "START" });
    // Whoever does not decide gets the fallback, so the game always goes on.
    for (let minute = 0; minute < 40; minute++) {
      if (latest?.view.phase.name === "FINISHED") break;
      vi.advanceTimersByTime(60_000);
    }
    server.stop();
    expect(latest?.view.players).toHaveLength(figureCount);
    const phase = latest?.view.phase;
    if (phase?.name !== "FINISHED") throw new Error("The game never ended");
    expect(phase.ranking).toHaveLength(figureCount);
    expect(phase.ranking.filter(({ you }) => you)).toHaveLength(1);
  },
);
