// How a stack of upright barrels with boards in between stands, bends and falls.
// There are two ways to end it. A board tips over once the weight above it is
// beyond the outermost barrel that carries it, and leans to that side before. And
// a board snaps once the gap between two barrels is too wide for its load, and
// sags there before.

import {
  moveFrom,
  roundFinely,
  swing,
  type Seat,
  type Sway,
} from "./balance.ts";

/** Every length is in meters. */
export const stackSizes = {
  barrel: { radius: 0.36, height: 0.86 },
  board: { halfWidth: 1.42, height: 0.1 },
  /** From the middle of one barrel to the middle of the next one. */
  distance: 0.95,
  /** A tray of eggs lies on top, because somebody has to suffer. */
  tray: { halfWidth: 0.62, height: 0.2 },
} as const;

/** How many barrels stand next to each other, and on top of each other. */
export const columnCount = 3;
export const layerCount = 4;
export const slotCount = columnCount * layerCount;

/** Compared to a barrel. */
const weights = { barrel: 1, board: 0.55, tray: 0.5 };

const balance = {
  /**
   * How far a board gives way whose weight is right above the edge, in radians.
   * It grows with the square, so the first mistakes are forgiven.
   */
  lean: 0.1,
  /** Which share of that happens in every step. */
  creep: 0.1,
  /** Swings per second with all barrels. The looser it gets, the slower. */
  frequency: 1,
  /** So little that a push is still there when the next one has a turn. */
  damping: 0.45,
  /** How quickly it swings up to what it does at least. */
  unrest: 3,
  /** What pulling out a barrel does, even if nothing rests on it. */
  push: 0.5,
  /** What comes on top for the weight of every barrel that rests on it. */
  jerk: 0.05,
  /** With this load above a gap of one meter, a board would snap. */
  strength: 18,
  /** A board that loses a barrel bounces before it comes to rest. */
  bounce: { frequency: 1.6, damping: 7 },
} as const;

/** Slots are counted from the lower left, row by row. */
export interface Stack extends Sway {
  /** Whether there still is a barrel, by the number of the slot. */
  readonly barrels: readonly boolean[];
  /** How far the board on top of each layer gave way, positive to the right. */
  readonly leans: readonly number[];
  /**
   * How far the same boards sag, from 0 for straight to 1 for broken. They bounce
   * like everything else that sways.
   */
  readonly bends: readonly Sway[];
  /** How far it sways at least, in radians, however long nobody touches it. */
  readonly restlessness: number;
}

const atRest: Sway = { sway: 0, swaySpeed: 0 };

const layers = Array.from({ length: layerCount }, (_, layer) => layer);

export function createStack(missing: readonly number[]): Stack {
  return {
    ...atRest,
    restlessness: 0,
    barrels: Array.from(
      { length: slotCount },
      (_, slot) => !missing.includes(slot),
    ),
    leans: layers.map(() => 0),
    bends: layers.map(() => atRest),
  };
}

export function layerOf(slot: number): number {
  return Math.floor(slot / columnCount);
}

/** How far a slot is from the middle of its board. */
export function placeOf(slot: number): number {
  const column = slot % columnCount;
  return (column - (columnCount - 1) / 2) * stackSizes.distance;
}

/** The barrels that are still there in a layer, from left to right. */
export function listSlots(
  barrels: readonly boolean[],
  layer: number,
): number[] {
  const slots: number[] = [];
  for (let column = 0; column < columnCount; column++) {
    const slot = layer * columnCount + column;
    if (barrels[slot]) slots.push(slot);
  }
  return slots;
}

function listPlaces(barrels: readonly boolean[], layer: number): number[] {
  return listSlots(barrels, layer).map(placeOf);
}

function sumOf(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + value, 0);
}

/** The outer sides of the outermost barrels, or a point if there are none. */
function findSupport(places: readonly number[]): {
  left: number;
  right: number;
} {
  if (places.length === 0) return { left: 0, right: 0 };
  const { radius } = stackSizes.barrel;
  return {
    left: Math.min(...places) - radius,
    right: Math.max(...places) + radius,
  };
}

/**
 * How easily each layer gives way to the side. Like a table: the closer its legs
 * are together, and the fewer there are, the more it wobbles.
 */
function findLooseness(barrels: readonly boolean[]): number[] {
  return layers.map((layer) => {
    const places = listPlaces(barrels, layer);
    if (places.length === 0) return 0;
    const middle = sumOf(places) / places.length;
    const spread = sumOf(places.map((x) => (x - middle) * (x - middle)));
    const { radius } = stackSizes.barrel;
    return 1 / (spread + places.length * radius * radius);
  });
}

/** How loose a stack is that still has all of its barrels. */
const firmest = sumOf(findLooseness(createStack([]).barrels));

/**
 * From 1 for all barrels down to 0. Whatever is loose is handled with more care,
 * or the last barrels could not be pulled by anybody.
 */
function findSteadiness({ barrels }: Stack): number {
  return firmest / sumOf(findLooseness(barrels));
}

export interface StackShape {
  /** Where the barrels stand, the ground first. By their layer. */
  readonly floors: readonly Seat[];
  /** The bottoms of the boards, by the layer below them. */
  readonly boards: readonly Seat[];
  /** The top of the highest board. */
  readonly top: Seat;
  /**
   * For every layer, where the weight above it is: 0 in the middle of what
   * carries it, and 1 or -1 right above the edge. Beyond that, it falls.
   */
  readonly strains: readonly number[];
  /** The weight above every layer, compared to a barrel. */
  readonly loads: readonly number[];
}

/** Rules, bots and pictures ask for the same shapes again and again. */
const knownShapes = new WeakMap<Stack, StackShape>();

/** Everything that follows from how crooked a stack is at this moment. */
export function shapeOfStack(stack: Stack): StackShape {
  const known = knownShapes.get(stack);
  if (known) return known;
  const shape = findShape(stack);
  knownShapes.set(stack, shape);
  return shape;
}

const ground: Seat = { x: 0, y: 0, angle: 0 };

function findShape({ barrels, leans, sway }: Stack): StackShape {
  const { barrel, board, tray } = stackSizes;
  const looseness = findLooseness(barrels);
  const totalLooseness = sumOf(looseness);
  const floors: Seat[] = [];
  const boards: Seat[] = [];
  const edges: { left: number; right: number }[] = [];
  let floor = ground;
  for (const layer of layers) {
    floors.push(floor);
    const { left, right } = findSupport(listPlaces(barrels, layer));
    const top = moveFrom(floor, 0, barrel.height);
    edges.push({
      left: moveFrom(top, left, 0).x,
      right: moveFrom(top, right, 0).x,
    });
    // The weakest layer moves the most.
    const share = (looseness[layer] ?? 0) / totalLooseness;
    const give = (leans[layer] ?? 0) + sway * share;
    // It tips over the edge on that side, so a gap opens on the other one.
    const edge = give > 0 ? right : left;
    const hinge = { ...moveFrom(top, edge, 0), angle: floor.angle + give };
    const bottom = moveFrom(hinge, -edge, 0);
    boards.push(bottom);
    floor = moveFrom(bottom, 0, board.height);
  }

  const strains = layers.map(() => 0);
  const loads = layers.map(() => 0);
  let weight = weights.tray;
  let moment = weights.tray * moveFrom(floor, 0, tray.height / 2).x;
  for (const layer of layers.toReversed()) {
    const { left, right } = edges[layer] ?? { left: 0, right: 0 };
    weight += weights.board;
    moment += weights.board * (boards[layer] ?? floor).x;
    // A layer without barrels cannot hold anything.
    const width = Math.max(0.01, right - left);
    strains[layer] = (2 * (moment / weight) - left - right) / width;
    loads[layer] = weight;
    for (const x of listPlaces(barrels, layer)) {
      const stand = floors[layer] ?? floor;
      weight += weights.barrel;
      moment += weights.barrel * moveFrom(stand, x, barrel.height / 2).x;
    }
  }
  return { floors, boards, top: floor, strains, loads };
}

/** A part of a board that nothing carries, by the places of its two ends. */
export interface Gap {
  readonly from: number;
  readonly to: number;
}

/** The widest one of a layer. Without a gap, both ends are the same. */
export function findWidestGap(barrels: readonly boolean[], layer: number): Gap {
  const places = listPlaces(barrels, layer);
  let widest: Gap = { from: 0, to: 0 };
  places.forEach((to, index) => {
    const from = places[index - 1] ?? to;
    if (to - from > widest.to - widest.from) widest = { from, to };
  });
  return widest;
}

/** Where the bending of a board comes to rest, from 0 to 1 and beyond. */
function findBend(stack: Stack, layer: number): number {
  const { from, to } = findWidestGap(stack.barrels, layer);
  const missing = Math.max(0, to - from - stackSizes.distance);
  const load = shapeOfStack(stack).loads[layer] ?? 0;
  return (load * missing * (to - from)) / balance.strength;
}

/** How much everybody has to worry, from 0 to 1 and beyond. */
export function findStrain(stack: Stack): number {
  return Math.max(
    ...shapeOfStack(stack).strains.map(Math.abs),
    ...stack.bends.map(({ sway }) => sway),
  );
}

/** How a stack ends. */
export interface Failure {
  readonly layer: number;
  /**
   * The side to which everything above tips over, or 0 if the board snaps and it
   * falls into the gap.
   */
  readonly side: number;
}

/** Nothing as long as everything holds. */
export function findFailure(stack: Stack): Failure | undefined {
  const { strains } = shapeOfStack(stack);
  let worst: Failure | undefined;
  let most = 1;
  strains.forEach((strain, layer) => {
    const bend = stack.bends[layer]?.sway ?? 0;
    if (Math.abs(strain) >= most) {
      most = Math.abs(strain);
      worst = { layer, side: strain > 0 ? 1 : -1 };
    }
    if (bend >= most) {
      most = bend;
      worst = { layer, side: 0 };
    }
  });
  return worst;
}

/** Lets one step pass. */
export function settleStack(stack: Stack): Stack {
  const { strains } = shapeOfStack(stack);
  const { lean, creep, frequency, damping, unrest, bounce } = balance;
  const steadiness = findSteadiness(stack);
  const pace = frequency * Math.sqrt(steadiness);
  const reach = Math.hypot(stack.sway, stack.swaySpeed / (2 * Math.PI * pace));
  // Below that, it swings up instead of coming to rest.
  const isTooCalm = reach < stack.restlessness * steadiness;
  return {
    ...stack,
    ...swing(stack, {
      goal: 0,
      frequency: pace,
      damping: isTooCalm ? -unrest : damping,
    }),
    leans: stack.leans.map((before, layer) => {
      const strain = strains[layer] ?? 0;
      const goal = lean * strain * Math.abs(strain);
      return roundFinely(before + (goal - before) * creep);
    }),
    bends: stack.bends.map((bend, layer) =>
      swing(bend, { goal: findBend(stack, layer), ...bounce }),
    ),
  };
}

/**
 * How many barrels would weigh as much as what rests on this one. A board is
 * stiff, so whoever stands close to the weight carries more of it.
 */
export function findLoad(stack: Stack, slot: number): number {
  const layer = layerOf(slot);
  const places = listPlaces(stack.barrels, layer);
  const { strains, loads } = shapeOfStack(stack);
  const load = loads[layer] ?? 0;
  const middle = sumOf(places) / places.length;
  const spread = sumOf(places.map((x) => (x - middle) * (x - middle)));
  if (spread === 0) return load;
  const { left, right } = findSupport(places);
  const weightX = (left + right + (strains[layer] ?? 0) * (right - left)) / 2;
  const lever = (weightX - middle) * (placeOf(slot) - middle);
  const share = 1 / places.length + lever / spread;
  return load * Math.min(1, Math.max(0, share));
}

/** Takes a barrel out, which gives everything a push to the side of `pull`. */
export function takeBarrel(stack: Stack, slot: number, pull: number): Stack {
  const push =
    findSteadiness(stack) *
    (balance.push + balance.jerk * findLoad(stack, slot));
  return {
    ...stack,
    barrels: stack.barrels.map((isThere, other) => isThere && other !== slot),
    swaySpeed: roundFinely(stack.swaySpeed + pull * push),
  };
}

/** So long after a pull, a stack that will fall has fallen. */
const foresightSteps = 90;

/** The largest strain if nobody touches it from now on. With 1, it falls. */
export function foreseeStrain(stack: Stack): number {
  let current = stack;
  let worst = findStrain(current);
  for (let step = 0; step < foresightSteps && worst < 1; step++) {
    current = settleStack(current);
    worst = Math.max(worst, findStrain(current));
  }
  return worst;
}

/** The same if somebody pulls out this barrel right now. */
export function foreseePull(stack: Stack, slot: number, pull: number): number {
  return foreseeStrain(takeBarrel(stack, slot, pull));
}

/** What still counts as safe, if somebody waits for the right moment. */
const safeStrain = 0.8;

/** Until every board has given way as far as it will. */
const calmSteps = 40;

/**
 * Which barrels somebody can pull out if they wait for the right moment. Whoever
 * pulls against the swing gets away with even less than in a stack at rest.
 */
export function listSafeSlots(stack: Stack, pull: number): number[] {
  const { restlessness } = stack;
  let calm: Stack = { ...stack, ...atRest, restlessness: 0 };
  for (let step = 0; step < calmSteps; step++) calm = settleStack(calm);
  // But it will not stay that calm.
  calm = { ...calm, restlessness };
  return [...calm.barrels.keys()].filter(
    (slot) => calm.barrels[slot] && foreseePull(calm, slot, pull) < safeStrain,
  );
}
