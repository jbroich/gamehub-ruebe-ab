// Whatever comes to the cake without an invitation. Where an insect is follows
// from its entry and from the number of the step, so every page sees the same.

import { stepsPerSecond } from "../movement.ts";
import { cosineOf, sineOfTurns } from "./trigonometry.ts";

export type InsectKind = "FLY" | "BLUEBOTTLE" | "WASP";

interface Habits {
  /** What it is worth to whoever hits it. */
  readonly points: number;
  /** In meters, as seen from above. */
  readonly radius: number;
  /** How long it stays if nobody disturbs it, in steps. */
  readonly stay: readonly [least: number, most: number];
  /** How quickly it notices a shadow, compared to a fly. */
  readonly caution: number;
  /** How far it swings to the side on its way, and how often. */
  readonly swing: number;
  readonly swings: number;
}

export const insects: Readonly<Record<InsectKind, Habits>> = {
  FLY: {
    points: 1,
    radius: 0.24,
    stay: [120, 210],
    caution: 1,
    swing: 0.7,
    swings: 2,
  },
  // Fat, and it knows why.
  BLUEBOTTLE: {
    points: 3,
    radius: 0.36,
    stay: [100, 160],
    caution: 1.35,
    swing: 1.5,
    swings: 1,
  },
  // It is afraid of nobody.
  WASP: {
    points: 0,
    radius: 0.34,
    stay: [130, 200],
    caution: 0,
    swing: 0.45,
    swings: 5,
  },
};

export const insectKinds = ["FLY", "BLUEBOTTLE", "WASP"] as const;

export interface Insect {
  readonly id: number;
  readonly kind: InsectKind;
  /** Where it sits down, */
  readonly x: number;
  readonly z: number;
  /** and in which step. Before that, it is on its way. */
  readonly landsAt: number;
  /** From where it comes and where it goes, in full turns around the cake. */
  readonly from: number;
  /** In which step it leaves, once it has decided that. */
  readonly leavesAt?: number;
  /** In which step somebody hit it. */
  readonly hitAt?: number;
}

/** So many steps before it lands, everybody sees it coming. */
export const approachSteps = Math.round(1.2 * stepsPerSecond);
/** So long it takes until it is out of sight. */
export const departureSteps = Math.round(0.8 * stepsPerSecond);
/** It cleans its legs for so many steps, and looks around for as many others. */
const [cleaning, watching] = [44, 30];

/** Whether it is there to be hit, as seen in this step. */
export function isSitting(
  { landsAt, leavesAt = Infinity, hitAt = Infinity }: Insect,
  step: number,
): boolean {
  return step >= landsAt && step < leavesAt && step < hitAt;
}

/** Whoever cleans their legs does not notice much. */
export function isCleaning({ id, landsAt }: Insect, step: number): boolean {
  const beat = step - landsAt + ((id * 19) % 40);
  return step >= landsAt && beat % (cleaning + watching) < cleaning;
}

export interface InsectPlace {
  readonly x: number;
  /** Above the cake. */
  readonly y: number;
  readonly z: number;
  readonly isFlying: boolean;
}

/** Where it is in a step, or nothing if it is not to be seen. */
export function findInsect(
  insect: Insect,
  step: number,
): InsectPlace | undefined {
  const { kind, x, z, landsAt, from, leavesAt = Infinity } = insect;
  const missing = landsAt - step;
  if (missing > approachSteps) return undefined;
  if (step >= (insect.hitAt ?? Infinity)) return undefined;
  if (missing > 0) return fly(insect, missing / approachSteps, from);
  const gone = (step - leavesAt) / departureSteps;
  if (gone > 1) return undefined;
  if (gone > 0) return fly(insect, gone, from + 0.37);
  if (kind !== "WASP") return { x, y: 0, z, isFlying: false };
  // It never sits still, which is one more way to know it.
  const beat = (step - landsAt) / 26;
  const calm = Math.min(1, (step - landsAt) / 10);
  const crawl = 0.14 * calm * sineOfTurns(beat);
  return { x: x + crawl, y: 0, z, isFlying: false };
}

/** @param share From 0, where it sits, to 1, where it comes from. */
function fly(
  { kind, x, z }: Insect,
  share: number,
  direction: number,
): InsectPlace {
  const { swing, swings } = insects[kind];
  const [aheadX, aheadZ] = [
    sineOfTurns(direction + 0.25),
    sineOfTurns(direction),
  ];
  const reach = 8.5 * share;
  const aside = swing * sineOfTurns(share * swings) * (1 - 0.3 * share);
  return {
    x: x + aheadX * reach - aheadZ * aside,
    // It comes down steeply at the end, and a bit from above.
    y: 3.4 * (1 - cosineOf(1.5 * share)) + 1.4 * share,
    z: z + 0.7 * (aheadZ * reach + aheadX * aside),
    isFlying: true,
  };
}
