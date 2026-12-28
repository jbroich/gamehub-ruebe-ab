import { expect, test } from "vitest";
import { wreckingBall } from "../src/server/minigames/wrecking-ball.ts";
import {
  wreckingBall as numbers,
  type WreckingBallDetails,
} from "../src/shared/minigames/wrecking-ball.ts";
import {
  expectFairPlaces,
  expectStrengthToCount,
  findAverage,
  findShareOfTurns,
  playCrowds,
} from "./crowd.ts";

test("about half of the points come from shoves, and it stays open", () => {
  const games = playCrowds(wreckingBall, 24);
  const counts = games.map(({ details }) => {
    const known = details as WreckingBallDetails[];
    const hits = new Set(known.map(({ lastHit }) => lastHit).filter(Boolean));
    const packets = new Set(
      known.map(({ packet }) => packet?.taken?.step).filter(Boolean),
    );
    return {
      flights: hits.size,
      shoved: [...hits].filter((hit) => hit?.by !== undefined).length,
      packets: packets.size,
    };
  });
  const flights = findAverage(counts.map((count) => count.flights));
  const shoved = findAverage(counts.map((count) => count.shoved));
  const packets = findAverage(counts.map((count) => count.packets));
  expect(flights).toBeGreaterThan(8);
  expect(shoved / flights).toBeGreaterThan(0.6);
  expect(packets).toBeGreaterThan(10);
  // Whoever only waits for the wages does not get far.
  const { shoveWorth, packetWorth } = numbers;
  const [fromShoves, fromWages] = [shoved * shoveWorth, packets * packetWorth];
  expect(fromShoves / (fromShoves + fromWages)).toBeGreaterThan(0.4);
  expect(findShareOfTurns(games)).toBeGreaterThan(0.15);
});

test.each([2, 6])("no place at the start decides who wins (%i)", (count) => {
  expectFairPlaces(wreckingBall, count);
});

test("a stronger bot wins more often", () => {
  expectStrengthToCount(wreckingBall);
});
