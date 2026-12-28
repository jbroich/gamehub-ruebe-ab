import { expect, test, vi } from "vitest";
import { cranePull } from "../src/server/minigames/crane-pull.ts";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import type { Autopilot } from "../src/server/room.ts";
import { idle, stepsPerSecond } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

vi.setConfig({ testTimeout: 30_000 });

type Hand = BotStrength | Autopilot;
/** As fast as somebody can, without looking at anything. */
const hammerOnKey: Autopilot = (_, step) => ({ ...idle, jump: step % 4 < 2 });
const sleep: Autopilot = () => idle;

/** A whole round without any player. */
function play(seed: number, hands: readonly Hand[]) {
  const { rules, createBot } = cranePull.create({
    figureCount: hands.length,
    random: createRandom(seed * 104_729),
  });
  const steerers = hands.map((hand, position) =>
    typeof hand === "function"
      ? hand
      : createBot({
          position,
          strength: hand,
          random: createRandom(seed * 7919 + position * 1013),
        }),
  );
  let { pawns } = rules;
  let step = 0;
  while (!rules.isOver) {
    step++;
    const seen = pawns;
    const inputs = steerers.map((steer) => steer(seen, step));
    pawns = rules.step(seen, inputs, step);
  }
  const [winners = []] = rules.rank();
  return { seconds: step / stepsPerSecond, winners };
}

function compare(count: number, hands: readonly Hand[]) {
  const rounds = Array.from({ length: count }, (_, seed) =>
    play(seed + 1, hands),
  );
  const seconds = rounds.map((round) => round.seconds);
  return {
    /** Of the first team, which stands on the left. */
    winShare:
      rounds
        .filter(({ winners }) => winners.length < hands.length)
        .filter(({ winners }) => winners.includes(0)).length / count,
    averageSeconds: seconds.reduce((sum, one) => sum + one, 0) / count,
    longestSeconds: Math.max(...seconds),
  };
}

test("equal teams win equally often, after a bit more than half a minute", () => {
  for (const figureCount of [2, 4, 6]) {
    const team = Array<Hand>(figureCount).fill("AVERAGE");
    const { winShare, averageSeconds, longestSeconds } = compare(200, team);
    expect(winShare, String(figureCount)).toBeGreaterThan(0.4);
    expect(winShare, String(figureCount)).toBeLessThan(0.6);
    expect(averageSeconds).toBeGreaterThan(30);
    expect(longestSeconds).toBeLessThanOrEqual(40);
  }
});

test("a stronger team wins more often, but not always", () => {
  const { winShare } = compare(150, ["STRONG", "STRONG", "WEAK", "WEAK"]);
  expect(winShare).toBeGreaterThan(0.8);
  const close = compare(150, ["STRONG", "AVERAGE", "AVERAGE", "AVERAGE"]);
  expect(close.winShare).toBeGreaterThan(0.5);
  expect(close.winShare).toBeLessThan(0.9);
});

test("hammering on the key loses against every team in rhythm", () => {
  const both = compare(60, [hammerOnKey, hammerOnKey, "WEAK", "WEAK"]);
  expect(both.winShare).toBe(0);
  const one = compare(60, [hammerOnKey, "STRONG", "WEAK", "WEAK"]);
  expect(one.winShare).toBeLessThan(0.15);
});

test("a team needs all of its hands", () => {
  const { winShare } = compare(60, [sleep, "STRONG", "WEAK", "WEAK"]);
  expect(winShare).toBeLessThan(0.05);
});
