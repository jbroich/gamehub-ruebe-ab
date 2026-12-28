import { expect, test } from "vitest";
import {
  missileSeconds,
  planFinale,
  planMissiles,
} from "../src/client/minigames/finale/plan.ts";
import { findDurations } from "../src/server/minigames/frame.ts";
import { stepsPerSecond } from "../src/shared/movement.ts";

const plans = (["EVERYONE", "DUEL"] as const).flatMap((kind) => {
  const { rankingSteps, botRankingSteps } = findDurations(kind, {
    isKnown: false,
    hasPlayers: true,
  });
  return [rankingSteps, botRankingSteps].map((steps) =>
    planFinale(steps / stepsPerSecond),
  );
});

test.each(plans)("everything has its turn within $seconds seconds", (plan) => {
  const { stageAt, titleAt, peltedAt, rankedAt, paidAt, payingSeconds } = plan;
  expect(stageAt).toBeGreaterThan(0.7);
  expect(titleAt).toBeGreaterThan(stageAt);
  expect(peltedAt).toBeGreaterThan(titleAt);
  // Nothing flies through the picture of the game.
  expect(peltedAt - missileSeconds).toBeGreaterThan(stageAt - 0.1);
  // First the name, then the money, and then everybody else.
  expect(paidAt).toBeGreaterThan(titleAt);
  expect(rankedAt).toBeGreaterThan(paidAt);
  expect(rankedAt).toBeLessThan(plan.seconds - 0.8);
  // Whoever wants to know what it was worth can still read it afterwards.
  expect(paidAt + payingSeconds).toBeLessThan(plan.seconds - 0.4);
});

test("whoever did not win gets something thrown at them", () => {
  const missiles = planMissiles([[2], [0], [1, 3]], { peltedAt: 3 });
  const countFor = (target: number) =>
    missiles.filter((missile) => missile.target === target).length;
  expect([0, 1, 2, 3].map(countFor)).toEqual([2, 3, 0, 3]);
  expect(missiles[0]).toMatchObject({ target: 0, landsAt: 3, number: 0 });
  const times = missiles.map(({ landsAt }) => landsAt);
  expect(times).toEqual(times.toSorted((one, other) => one - other));
});

test("if nobody won, nobody is spared", () => {
  const missiles = planMissiles([[0, 1, 2]], { peltedAt: 3 });
  expect(missiles.map(({ target }) => target)).toEqual([0, 1, 2]);
});
