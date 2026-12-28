import { expect, test } from "vitest";
import { pickleJar } from "../src/server/minigames/pickle-jar.ts";
import { isLying } from "../src/shared/minigames/pickle-jar.ts";
import { type Pawn, stepsPerSecond } from "../src/shared/movement.ts";
import {
  expectFairPlaces,
  expectStrengthToCount,
  findShareOfTurns,
  playCrowds,
} from "./crowd.ts";
import { range } from "./duel.ts";

test("nobody lies around for long, and it stays open until the end", () => {
  const games = playCrowds(pickleJar, 24);
  const baths: number[] = [];
  for (const { states } of games) {
    for (const position of range(4)) {
      let bath = 0;
      for (const pawns of states) {
        if (isLying(pawns[position] as Pawn)) bath++;
        else if (bath > 0) {
          baths.push(bath);
          bath = 0;
        }
      }
    }
  }
  const sorted = baths.toSorted((one, other) => one - other);
  const usual = sorted[Math.floor(sorted.length * 0.9)] ?? Infinity;
  expect(usual / stepsPerSecond).toBeLessThan(4.5);
  expect(findShareOfTurns(games)).toBeGreaterThan(0.15);
});

test.each([2, 6])("no place at the start decides who wins (%i)", (count) => {
  expectFairPlaces(pickleJar, count);
});

test("a stronger bot wins more often", () => {
  expectStrengthToCount(pickleJar);
});
