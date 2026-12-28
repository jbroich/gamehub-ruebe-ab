import { describe, expect, test } from "vitest";
import { foreman } from "../src/client/minigames/foreman/foreman.ts";
import { foreman as server } from "../src/server/minigames/foreman.ts";
import { hasFallen } from "../src/shared/movement.ts";
import { range } from "./duel.ts";
import { watchGame } from "./watch-game.ts";

describe.each([4, 6])("Schichtleiter with %i", (figureCount) => {
  const leaderCount = figureCount === 4 ? 1 : 2;
  const crewCount = figureCount - leaderCount;
  const games = range(4).map((seed) =>
    watchGame(server, foreman, { figureCount, seed, own: leaderCount }),
  );

  test("whoever lands in the container changes sides on the board", () => {
    for (const { states, scores, happenings } of games) {
      const gone = (states.at(-1) ?? []).filter(hasFallen).length;
      expect(scores.map((score) => score?.value)).toEqual([
        gone,
        crewCount - gone,
      ]);
      // With a goal, the management sees how many are still missing.
      expect(scores[0]?.goal).toBe(crewCount);
      const falls = happenings.filter(({ kind }) => kind === "LOSE");
      expect(falls).toHaveLength(gone);
    }
  });

  test("the management wins exactly when nobody of the crew is left", () => {
    for (const { ranking, scores } of games) {
      const hasLeaderWon = ranking[0]?.includes(0) ?? false;
      expect(scores[1]?.value === 0).toBe(hasLeaderWon);
    }
  });

  test("shows the way to the crew only, and only if they need it", () => {
    const [{ round, end } = {}] = games;
    if (!round || !end) throw new Error("There is no game to look at");
    const at = (x: number) => ({
      ...end,
      pawns: end.pawns.map((pawn) => ({ ...pawn, x, y: 0 })),
    });
    expect(round.findTarget?.(0, at(-1))).toBeUndefined();
    expect(round.findTarget?.(leaderCount, at(3.5))).toBeUndefined();
    expect(round.findTarget?.(leaderCount, at(-1))?.[0]).toBeGreaterThan(0);
  });
});
