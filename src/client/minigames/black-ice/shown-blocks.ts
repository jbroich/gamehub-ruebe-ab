import {
  blackIce as rules,
  findDistance,
  type IceBlock,
  type IceRink,
} from "../../../shared/minigames/black-ice.ts";
import { blendPlaces } from "../../../shared/minigames/loose-things.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import { findJourneyStep } from "../journey.ts";
import type { Happening } from "../minigame.ts";
import type { Moment } from "../moment.ts";

/**
 * After so many steps, the blocks of the others are in the present. By then, none
 * of them has reached the middle.
 */
const catchUpSteps = 0.6 * stepsPerSecond;

/** The plate leans over so far, in radians, */
const steepest = 0.5;
/** and blocks need a moment before they give in. */
const holdSeconds = 0.12;
/** In meters per second squared. Steeper than it looks, or it would take ages. */
const slideAcceleration = 27;
const fallAcceleration = 24;

/**
 * Everything on the ice as this page has to show it: in the present, so that the
 * own block leaves as fast as it is, right when the key is released. The others
 * are seen a bit later, so their blocks have to hurry until they catch up.
 */
export function listShownBlocks(
  rink: IceRink,
  moment: Pick<Moment, "step" | "seenStep">,
  own: number,
): readonly IceBlock[] {
  const { step } = moment;
  const cleared = findClearedSeconds(rink, step);
  if (cleared !== undefined) return slideOff(rink, step, cleared);
  return blendBlocks(rink, step).flatMap((block) => {
    const push = rink.findPush(block.id);
    const isLate =
      push !== undefined &&
      block.owner !== own &&
      step - push.step < catchUpSteps;
    if (!isLate) return [block];
    const shown = findJourneyStep(
      {
        startsAt: push.step,
        endsAt: push.step + catchUpSteps,
        isFromOwn: false,
        isToOwn: true,
      },
      moment,
    );
    return blendBlocks(rink, shown).filter(({ id }) => id === block.id);
  });
}

/** Between two steps, blocks move evenly. */
function blendBlocks(rink: IceRink, step: number): readonly IceBlock[] {
  const before = rink.blocksAt(Math.floor(step));
  const share = Math.max(0, step) % 1;
  if (share === 0) return before;
  const after = rink.blocksAt(Math.ceil(step));
  if (after === before) return before;
  return before.map((block) => {
    const next = after.find(({ id }) => id === block.id) ?? block;
    return { ...block, ...blendPlaces(block, next, share) };
  });
}

/** For how long the ice has been cleared, as long as that takes. */
function findClearedSeconds(rink: IceRink, step: number): number | undefined {
  const clearing = rink.findClearing(step);
  if (clearing === undefined) return undefined;
  const seconds = (step - clearing) / stepsPerSecond;
  return seconds * stepsPerSecond < rules.clearing ? seconds : undefined;
}

/** How far the plate leans towards the camera, in radians. */
export function findTilt(rink: IceRink, step: number): number {
  const seconds = findClearedSeconds(rink, step);
  if (seconds === undefined) return 0;
  const total = rules.clearing / stepsPerSecond;
  const up = ease(seconds / 0.4);
  const down = ease((total - seconds) / 0.3);
  return steepest * Math.min(up, down);
}

function ease(share: number): number {
  const clamped = Math.min(1, Math.max(0, share));
  return clamped * clamped * (3 - 2 * clamped);
}

/**
 * The rules just take the blocks away. On this page, the plate leans over and
 * everything slides into the water in front of it.
 */
function slideOff(
  rink: IceRink,
  step: number,
  seconds: number,
): readonly IceBlock[] {
  const clearing = rink.findClearing(step) ?? step;
  const tilt = findTilt(rink, step);
  const [sine, cosine] = [Math.sin(tilt), Math.cos(tilt)];
  const sliding = Math.max(0, seconds - holdSeconds);
  return rink
    .blocksAt(clearing - 1)
    .filter(({ y }) => y === 0)
    .map((block) => {
      const { x, z } = block;
      const edge = Math.sqrt(Math.max(0, rink.plateRadius ** 2 - x * x));
      const slid = (slideAcceleration / 2) * sliding * sliding;
      const falling = sliding - Math.sqrt((2 * (edge - z)) / slideAcceleration);
      const along = z + slid;
      const drop = falling > 0 ? (fallAcceleration / 2) * falling ** 2 : 0;
      return {
        ...block,
        y: -along * sine - drop,
        z: falling > 0 ? edge * cosine + (along - edge) : along * cosine,
      };
    });
}

/** Who would get how many points if the game was over now, by position. */
export function findLeaders(
  rink: IceRink,
  blocks: readonly IceBlock[],
  step: number,
): { block: IceBlock; points: number }[] {
  const isLast = rink.findGame(step) === rules.gameCount - 1;
  const best = new Map<number, IceBlock>();
  const lying = blocks.filter(
    (block) => block.y === 0 && findDistance(block) <= rules.firmRadius,
  );
  for (const block of lying.toSorted(
    (one, other) => findDistance(one) - findDistance(other),
  )) {
    if (!best.has(block.owner)) best.set(block.owner, block);
  }
  return [...best.values()]
    .slice(0, rules.points.length)
    .map((block, place) => ({
      block,
      points: (rules.points[place] ?? 0) * (isLast ? 2 : 1),
    }));
}

/** Tells once if a block breaks through the ice. */
export function createReporter(rink: IceRink) {
  const told = new Set<number>();

  return ({ step }: Pick<Moment, "step">): readonly Happening[] =>
    rink.blocksAt(Math.floor(step)).flatMap((block) => {
      const { id, owner, x, z, creaks } = block;
      if (creaks <= rules.creaking || told.has(id)) return [];
      told.add(id);
      const at = [x, 0.6, z] as const;
      return [{ kind: "LOSE", position: owner, at, text: "Knack!" }];
    });
}
