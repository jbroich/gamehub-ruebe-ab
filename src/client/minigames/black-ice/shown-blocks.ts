import {
  blackIce as rules,
  findDistance,
  type IceBlock,
  type IceRink,
} from "../../../shared/minigames/black-ice.ts";
import { blendPlaces } from "../../../shared/minigames/loose-things.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import { findJourneyStep } from "../journey.ts";
import type { Moment } from "../moment.ts";

/**
 * After so many steps, the own block is where everybody else sees it, too. By
 * then, it has hardly reached the others.
 */
const catchUpSteps = 1.2 * stepsPerSecond;

/** The plate leans over so far, in radians, */
const steepest = 0.5;
/** and blocks need a moment before they give in. */
const holdSeconds = 0.12;
/** In meters per second squared. Steeper than it looks, or it would take ages. */
const slideAcceleration = 19;
const fallAcceleration = 16;

/**
 * Everything on the ice as this page has to show it. All of it is a bit in the
 * past, only the own block leaves at once, right when the key is released.
 */
export function listShownBlocks(
  rink: IceRink,
  moment: Pick<Moment, "step" | "seenStep">,
  own: number,
): readonly IceBlock[] {
  const cleared = findClearedSeconds(rink, moment.seenStep);
  if (cleared !== undefined) return slideOff(rink, moment.seenStep, cleared);
  const blocks = blendBlocks(rink, moment.seenStep);
  const latest = rink.findLatestPush(own);
  if (!latest || rink.findGame(latest.step) !== rink.findGame(moment.step)) {
    return blocks;
  }
  const step = findJourneyStep(
    {
      startsAt: latest.step,
      endsAt: latest.step + catchUpSteps,
      isFromOwn: true,
      isToOwn: false,
    },
    moment,
  );
  const id = rink.findBlockId(latest);
  const mine = blendBlocks(rink, step).filter((block) => block.id === id);
  return [...blocks.filter((block) => block.id !== id), ...mine];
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
      const edge = Math.sqrt(Math.max(0, rules.plateRadius ** 2 - x * x));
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
    (block) => block.y === 0 && findDistance(block) <= rink.firmRadius,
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
