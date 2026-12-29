import { describe, expect, test } from "vitest";
import { palletSumo } from "../src/client/minigames/pallet-sumo/pallet-sumo.ts";
import { palletSumo as server } from "../src/server/minigames/pallet-sumo.ts";
import {
  type PalletSumoDetails,
  palletSumo as rules,
} from "../src/shared/minigames/pallet-sumo.ts";
import { createPawn, hasFallen } from "../src/shared/movement.ts";
import { range } from "./duel.ts";
import { watchGame } from "./watch-game.ts";

describe("Palettensumo", () => {
  const games = range(12).map((seed) =>
    watchGame(server, palletSumo, { figureCount: 2, seed }),
  );

  test("whoever wins has more points in the end", () => {
    for (const { ranking, scores } of games) {
      const [[winner = -1] = [], [loser = -1] = []] = ranking;
      const [won, lost] = [scores[winner]?.value, scores[loser]?.value];
      expect(won).toBeGreaterThan(lost ?? NaN);
      expect(won).toBe(rules.pointsToWin);
    }
  });

  test("every bath is a point for the other one, once it can be seen", () => {
    for (const { changes, happenings } of games) {
      const falls = happenings.filter(({ kind }) => kind === "LOSE");
      const told = (list: { step: number }[]) => list.map(({ step }) => step);
      expect(told(changes)).toEqual(told(falls));
      expect(changes.map(({ position }) => 1 - position)).toEqual(
        falls.map(({ position }) => position),
      );
    }
  });

  test("a score does not change before anybody is seen falling", () => {
    const details: PalletSumoDetails = { breaks: [], falls: [] };
    const round = palletSumo.start(details, 2);
    const pawns = [createPawn(0, 0), createPawn(3, 0)];
    const read = (y: number) => {
      const seen = pawns.map((pawn, index) => (index ? { ...pawn, y } : pawn));
      const moment = { phase: "PLAYING", startsIn: 0, winners: [] } as const;
      return round.readScore?.(0, {
        ...moment,
        step: 9,
        seenStep: 4,
        pawns: seen,
      })?.value;
    };
    expect(read(0)).toBe(0);
    const fall = { step: 7, loser: 1, reason: "SHOVED" } as const;
    round.update({ ...details, falls: [fall] });
    expect(read(0)).toBe(0);
    expect(read(-0.2)).toBe(1);
  });

  test("warns whoever stands on a plank that is about to break", () => {
    for (const { happenings, moments, details, changes } of games) {
      expect(changes.length).toBeGreaterThan(0);
      const { breaks, falls } = details as PalletSumoDetails;
      const [lastRound = 0, over = 0] = falls.slice(-2).map(({ step }) => step);
      for (const { kind, position = -1, step } of happenings) {
        if (kind !== "WARN") continue;
        expect(
          hasFallen(moments[step - 1]?.pawns[position] ?? createPawn(0, 0)),
        ).toBe(false);
        // Everything before that broke off from another pallet.
        if (step < lastRound) continue;
        // What was about to break stays if the game is over before that.
        const next = breaks.find((broken) => broken.step > step)?.step ?? over;
        expect(next - step).toBeLessThanOrEqual(rules.announcedSteps);
      }
    }
    const warnings = games.flatMap(({ happenings }) =>
      happenings.filter(({ kind }) => kind === "WARN"),
    );
    expect(warnings.length).toBeGreaterThan(0);
  });
});
