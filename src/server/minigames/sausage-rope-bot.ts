import {
  type Row,
  sausageRope,
  type Swing,
} from "../../shared/minigames/sausage-rope.ts";
import { idle } from "../../shared/movement.ts";
import type { Random } from "../../shared/random.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a bot human. Times are in steps. */
interface Weaknesses {
  /** How far off its jumps usually are. */
  readonly spread: number;
  /** So long after a chain has stopped or gone on, it notices. */
  readonly reaction: number;
  /** How likely it dreams through a sweep, */
  readonly dream: number;
  /** and how likely it gets nervous and jumps much too early. */
  readonly nerves: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: { spread: 3.1, reaction: 11, dream: 0.035, nerves: 0.05 },
  AVERAGE: { spread: 2.3, reaction: 9.2, dream: 0.017, nerves: 0.028 },
  STRONG: { spread: 1.9, reaction: 8, dream: 0.008, nerves: 0.015 },
};

const { leastAir, mostAir } = sausageRope;
/** So long before a sweep, whoever does everything right takes off. */
const bestLead = (leastAir + mostAir) / 2;
/** A key that nobody holds. */
const pressSteps = 3;

interface Plan {
  /** How much earlier or later than it should be it jumps this time. */
  readonly error: number;
  readonly reaction: number;
}

/** Plays Wurstspringen with nothing but the one key a player has. */
export function createSausageRopeBot(
  row: Row,
  { strength, random }: BotOptions,
): Autopilot {
  const weakness = weaknesses[strength];
  /** By where and when a swing has begun. */
  const plans = new Map<string, Plan>();
  let releaseAt = 0;
  const jumpedFor = new Set<string>();

  function findPlan(name: string): Plan {
    const known = plans.get(name);
    if (known) return known;
    const luck = random();
    const isDreaming = luck < weakness.dream;
    const isNervous = !isDreaming && luck < weakness.dream + weakness.nerves;
    const slip = isDreaming ? 12 : isNervous ? -11 : 0;
    const plan = {
      error: drawNormal(random) * weakness.spread + slip,
      reaction: weakness.reaction * (0.75 + 0.5 * random()),
    };
    plans.set(name, plan);
    return plan;
  }

  return (_, step) => {
    if (step < releaseAt) return { ...idle, jump: true };
    for (const swing of row.details.swings) {
      const name = `${swing.chain} ${swing.from}`;
      if (jumpedFor.has(name) || swing.rests) continue;
      const { error, reaction } = findPlan(name);
      const sweepsAt = expectSweep(swing, step - reaction);
      if (sweepsAt === undefined) continue;
      const jumpsAt = sweepsAt - bestLead + error;
      if (step < jumpsAt || step > sweepsAt + mostAir) continue;
      jumpedFor.add(name);
      releaseAt = step + pressSteps;
      return { ...idle, jump: true };
    }
    return idle;
  };
}

/**
 * When a chain comes down, for whoever has seen everything up to a step. As long
 * as it goes up, everybody expects that it comes down at the same pace.
 */
function expectSweep(
  { from, topAt, fall, isFirst }: Swing,
  seenStep: number,
): number | undefined {
  if (fall && (seenStep >= fall.from || fall.from === topAt)) return fall.to;
  // It hangs up there, so whoever has noticed that waits.
  if (seenStep > topAt || isFirst) return undefined;
  return 2 * topAt - from;
}

/** Around 0, and rarely more than two away from it. */
function drawNormal(random: Random): number {
  return (random() + random() + random() + random() - 2) * Math.sqrt(3);
}
