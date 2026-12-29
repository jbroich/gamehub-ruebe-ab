import type { ActorMoment, StageMoment } from "./stage-moment.ts";

/**
 * Where everything is on the stage, in meters. The scene and the labels above it
 * both follow this, and so does the drawing for whoever has no scene.
 */
export interface StageLayout {
  /** Between two who stand next to each other. */
  readonly spacing: number;
  /** How high the crate of a single turf is. */
  readonly crateHeight: number;
  /** What the picture shows from top to bottom if nobody is more important. */
  readonly height: number;
  /** The height in the middle of that picture. */
  readonly middle: number;
}

/** The part of the picture that the camera shows. */
export interface StageShot {
  readonly x: number;
  readonly y: number;
  /** From top to bottom. */
  readonly height: number;
}

const usualHeight = 6.7;
const usualSpacing = 2.15;
/** Next to each other, six need more of the picture than four. */
const widestLine = 10.7;
/** On a phone, everybody moves together, or nobody would be large enough. */
const narrowSpacing = 1.24;
const margin = 0.3;
/** Below the ground are the names. */
const groundShare = { wide: 0.21, narrow: 0.17 };
const highestStack = 1.95;
const highestCrate = 0.36;

/**
 * @param count How many stand there.
 * @param mostTurfs Of anybody, with everything that may still come.
 * @param aspect Of the picture, as width / height.
 */
export function layOutStage(
  count: number,
  mostTurfs: number,
  aspect: number,
): StageLayout {
  const isNarrow = aspect < 1;
  const spacing = isNarrow
    ? narrowSpacing
    : Math.min(usualSpacing, widestLine / count);
  const width = count * spacing + margin;
  const height = Math.max(usualHeight, width / aspect);
  const share = isNarrow ? groundShare.narrow : groundShare.wide;
  return {
    spacing,
    crateHeight: Math.min(highestCrate, highestStack / Math.max(1, mostTurfs)),
    height,
    middle: (0.5 - share) * height,
  };
}

/** @param slot From 0 on the left. Fractions are on the way. */
export function placeInLine(
  slot: number,
  count: number,
  { spacing }: Pick<StageLayout, "spacing">,
): number {
  return (slot - (count - 1) / 2) * spacing;
}

const hopHeight = 0.62;

/** How high the feet of somebody are, while they jump or while they do not. */
export function findFeet(
  {
    boughtCount,
    giftCount,
    hop = -1,
  }: Pick<ActorMoment, "boughtCount" | "giftCount" | "hop">,
  { crateHeight }: Pick<StageLayout, "crateHeight">,
): number {
  const stack = (boughtCount + giftCount) * crateHeight;
  const angle = (hop * Math.PI) / 2;
  // After the turf has landed, they stand on it, so there is less left to fall.
  const height = hop < 0 ? hopHeight : hopHeight - crateHeight;
  return stack + height * Math.cos(angle);
}

/** So much is to be seen close to a winner, and further up than the feet. */
const closeUp = { height: 4.1, above: 1.15 };

/** What the camera shows of the stage at this moment. */
export function findShot(
  { step, actors, overview, cover = 0 }: StageMoment,
  layout: StageLayout,
  aspect: number,
): StageShot {
  const line = actors.length * layout.spacing + margin;
  const wholeHeight = Math.max(layout.height, line / aspect / (1 - cover));
  const whole = {
    x: (-cover / 2) * wholeHeight * aspect,
    y: (layout.middle / layout.height) * wholeHeight,
    height: wholeHeight,
  };
  const isAboutSome =
    step.type === "DECIDER_STARTED" || step.type === "WINNER_REVEALED";
  if (!isAboutSome || overview === 1) return whole;
  const places = step.figures.flatMap((figure) => {
    const actor = actors[figure];
    if (!actor) return [];
    const x = placeInLine(actor.slot, actors.length, layout);
    return [{ x, y: findFeet(actor, layout) }];
  });
  const [left, right] = [
    Math.min(...places.map(({ x }) => x)),
    Math.max(...places.map(({ x }) => x)),
  ];
  const width = right - left + 2 * layout.spacing;
  const height = Math.min(
    layout.height,
    Math.max(closeUp.height, width / aspect),
  );
  const mix = (from: number, to: number) => from + (to - from) * overview;
  const top = Math.max(...places.map(({ y }) => y));
  return {
    x: mix((left + right) / 2, whole.x),
    y: mix(top + closeUp.above, whole.y),
    height: mix(height, whole.height),
  };
}
