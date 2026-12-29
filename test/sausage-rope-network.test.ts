import { expect, test } from "vitest";
import { sausageRope as look } from "../src/client/minigames/sausage-rope/sausage-rope.ts";
import {
  createSausageRopeRules,
  readSkipping,
  sausageRope,
  type SausageRopeDetails,
} from "../src/shared/minigames/sausage-rope.ts";
import { idle, type Pawn } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { badConnection, type Conditions, World } from "./network.ts";

const goodConnection: Conditions = {
  delayMs: 8,
  jitterMs: 3,
  slowShare: 0,
  slowMs: 0,
};
const { leastAir, mostAir, mercySteps, sweptSteps } = sausageRope;

/** Clearly too late, clearly right, or clearly too early. */
const usualLeads = [-3, -2, -1, 5, 6, 7, 8, 9, 10, 11, 19, 20, 21];

function drawLead(random: () => number): number {
  return usualLeads[Math.floor(random() * usualLeads.length)] ?? 0;
}

interface Verdict {
  readonly player: number;
  /** So long after the key, the chain was on the ground on that screen. */
  readonly air: number;
  readonly isHit: boolean;
}

/**
 * Everybody presses the key at some moment around every sweep, sometimes right
 * and sometimes wrong. Compares what their own screen has shown with what the
 * server made of it.
 */
function compareScreens(conditions: readonly Conditions[], seed: number) {
  const figureCount = conditions.length;
  const rules = createSausageRopeRules({
    figureCount,
    random: createRandom(seed),
  });
  const rounds = conditions.map(() => look.start(rules.details, figureCount));
  for (const [player, round] of rounds.entries()) round.join?.(player);
  const random = createRandom(seed + 50);
  /** When everybody presses the key for a sweep, before it is on the ground. */
  const leads = conditions.map(() => new Map<number, number>());
  const pressed = conditions.map(() => new Map<number, number>());
  const sweeps = new Set<number>();
  const hits = conditions.map(() => new Set<number>());
  const seen = (player: number) => {
    const steps = world.pages[player]?.mirror.visibleSteps;
    return steps ?? { own: 0, others: 0 };
  };
  /** The largest difference between a page and what it thought before. */
  let wrongBumps = 0;
  const shownBumps = conditions.map(() => 0);
  const world: World = new World({
    starts: rules.pawns,
    arena: {
      server(pawns, inputs, step) {
        const moved = rules.step(pawns, inputs, step);
        const { swings } = rules.details as SausageRopeDetails;
        for (const { fall } of swings) if (fall) sweeps.add(fall.to);
        moved.forEach((pawn, player) => {
          const { bumps, sweptAt } = readSkipping(pawn);
          const before = readSkipping(pawns[player] as Pawn).bumps;
          if (bumps > before && sweptAt) hits[player]?.add(sweptAt);
        });
        return moved;
      },
      page: (player) => rounds[player]?.move ?? ((pawns) => [...pawns]),
    },
    conditions,
    seed,
    readInput(player) {
      const now = seen(player).others;
      for (const sweep of sweeps) {
        const known = leads[player]?.get(sweep);
        const lead = known ?? drawLead(random);
        if (known === undefined) leads[player]?.set(sweep, lead);
        if (now < sweep - lead || now > sweep - lead + 3) continue;
        if (!pressed[player]?.has(sweep)) pressed[player]?.set(sweep, now);
        return { ...idle, jump: true };
      }
      return idle;
    },
  });
  world.onFrame = (player) => {
    const { own, others } = seen(player);
    const round = rounds[player];
    const pawns = world.shownBy(player);
    for (const pawn of pawns) round?.adjust?.(pawn, others, own);
    const me = pawns[player];
    if (!me) return;
    const { bumps } = readSkipping(me);
    const before = shownBumps[player] ?? 0;
    if (bumps < before) wrongBumps++;
    shownBumps[player] = bumps;
  };
  while (world.now < 45_000 && !rules.isOver) {
    world.run(20);
    for (const round of rounds) round.update(rules.details);
  }
  const verdicts = conditions.flatMap((_, player): Verdict[] => {
    const own = hits[player] ?? new Set<number>();
    return [...sweeps].flatMap((sweep) => {
      const press = pressed[player]?.get(sweep);
      const isSpared = [...own].some(
        (hit) => hit < sweep && sweep <= hit + mercySteps,
      );
      // Right after another one, a key does nothing.
      const isResting = [...(pressed[player]?.values() ?? [])].some(
        (other) => press !== undefined && other < press && press < other + 31,
      );
      // Neither does it as long as somebody flies.
      const isFlying = [...own].some(
        (hit) => press !== undefined && press > hit && press < hit + sweptSteps,
      );
      if (press === undefined || isSpared || isResting || isFlying) return [];
      return [{ player, air: sweep - press, isHit: own.has(sweep) }];
    });
  });
  return { verdicts, wrongBumps };
}

test("a slow connection costs nobody a bump, and saves nobody from one", () => {
  const conditions = [goodConnection, badConnection, badConnection];
  let [clear, wrong, taken] = [0, 0, 0];
  for (const seed of [1, 2, 3, 4]) {
    const { verdicts, wrongBumps } = compareScreens(conditions, seed);
    taken += wrongBumps;
    for (const { air, isHit } of verdicts) {
      // Half a step is less than what anybody can see.
      const edge = Math.min(Math.abs(air - leastAir), Math.abs(air - mostAir));
      if (edge < 1) continue;
      clear++;
      const isAbove = air > leastAir && air < mostAir;
      if (isAbove === isHit) wrong++;
    }
  }
  expect(clear).toBeGreaterThan(90);
  expect(wrong / clear).toBeLessThan(0.02);
  // Nobody sees a bump that is taken back again, or almost nobody.
  expect(taken).toBeLessThanOrEqual(6);
});
