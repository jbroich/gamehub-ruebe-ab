import { expect, test } from "vitest";
import { wreckingBall } from "../src/server/minigames/wrecking-ball.ts";
import type { WreckingBallDetails } from "../src/shared/minigames/wrecking-ball.ts";
import {
  expectFairPlaces,
  expectStrengthToCount,
  findAverage,
  findShareOfTurns,
  playCrowds,
} from "./crowd.ts";

test("there are wages for everybody, somebody always flies, and it stays open", () => {
  const games = playCrowds(wreckingBall, 24);
  const counts = games.map(({ details }) => {
    const known = details as WreckingBallDetails[];
    const hits = new Set(known.map(({ lastHit }) => lastHit).filter(Boolean));
    const taken = known.flatMap(({ packets }) =>
      packets.flatMap((packet) => (packet.taken ? [packet.taken.step] : [])),
    );
    return { flights: hits.size, taken: new Set(taken).size };
  });
  expect(findAverage(counts.map(({ flights }) => flights))).toBeGreaterThan(5);
  expect(findAverage(counts.map(({ taken }) => taken))).toBeGreaterThan(20);
  expect(findShareOfTurns(games)).toBeGreaterThan(0.15);
});

test.each([2, 6])("no place at the start decides who wins (%i)", (count) => {
  expectFairPlaces(wreckingBall, count);
});

test("a stronger bot wins more often", () => {
  expectStrengthToCount(wreckingBall);
});
