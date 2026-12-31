// How crooked a stack looks. The rules only know which barrels are there, so all
// of this is for the show: at rest nothing moves, and after a pull everything
// wobbles once. The same barrels always look the same, whoever watches.

import { moveFrom, type Seat } from "../../../shared/minigames/balance.ts";
import {
  countAllSpares,
  layerCount,
  listSlots,
  placeOf,
  stackSizes,
  type Barrels,
} from "../../../shared/minigames/barrel-stack.ts";

/** A part of a board that nothing carries, by the places of its two ends. */
export interface Gap {
  readonly from: number;
  readonly to: number;
}

/** What each layer does to the board on top of it. */
export interface Pose {
  /** How far it leans to the right, in radians. */
  readonly leans: readonly number[];
  /** How deep it sags in the middle of its gap, in meters. */
  readonly sags: readonly number[];
}

const layers = Array.from({ length: layerCount }, (_, layer) => layer);

/** Towards where a barrel is missing, in radians. */
const lean = 0.022;
/** Without the barrel in the middle, and what the weight above adds to that. */
const sag = { least: 0.04, perLayer: 0.014 } as const;

const wobble = {
  /** Of the whole stack, in radians, and what comes on top once it is tight. */
  least: 0.075,
  tension: 0.09,
  /** Swings per second. */
  frequency: 1.9,
  /** Which share is left after a second. */
  decay: 0.03,
  /** After so many seconds, everything stands still again. */
  seconds: 0.75,
} as const;

/** The widest one of a layer. Without a gap, both ends are the same. */
export function findGap(barrels: Barrels, layer: number): Gap {
  const places = listSlots(barrels, layer).map(placeOf);
  const [from = 0, to = 0] = places;
  const isWide = places.length === 2 && to - from > stackSizes.distance * 1.5;
  return isWide ? { from, to } : { from: 0, to: 0 };
}

/** Whichever slots these are, their boards look the same at rest. */
export function poseAtRest(barrels: Barrels): Pose {
  return {
    leans: layers.map((layer) => {
      const places = listSlots(barrels, layer).map(placeOf);
      const sum = places.reduce((total, place) => total + place, 0);
      return -Math.sign(Math.round(sum * 100)) * lean;
    }),
    sags: layers.map((layer) => {
      const { from, to } = findGap(barrels, layer);
      const above = layerCount - 1 - layer;
      return to > from ? sag.least + sag.perLayer * above : 0;
    }),
  };
}

/** How little is left to pull, from 0 for a full stack to 1. */
export function findTension(barrels: Barrels): number {
  return 1 - countAllSpares(barrels) / (2 * layerCount);
}

/**
 * After a barrel was pulled, everything swings to whoever did it, back again, and
 * comes to rest.
 * @param options.before The barrels until then.
 * @param options.side Where whoever pulled stands.
 * @param options.seconds Since the barrel was out.
 */
export function poseAfterPull(
  barrels: Barrels,
  options: {
    readonly before: Barrels;
    readonly side: number;
    readonly seconds: number;
  },
): Pose {
  const { before, side, seconds } = options;
  const rest = poseAtRest(barrels);
  if (seconds >= wobble.seconds) return rest;
  const last = poseAtRest(before);
  // Fades out completely, so that there is no jerk when it stops.
  const left = 1 - seconds / wobble.seconds;
  const calm = wobble.decay ** seconds * left;
  const phase = 2 * Math.PI * wobble.frequency * seconds;
  const reach = wobble.least + wobble.tension * findTension(barrels);
  const sway = side * reach * calm * Math.sin(phase);
  const looseness = layers.map((layer) => findLooseness(barrels, layer));
  const total = looseness.reduce((sum, one) => sum + one, 0);
  // Whatever has changed swings over its new place, too.
  const share = calm * Math.cos(phase);
  const blend = (from = 0, to = 0) => to + (from - to) * share;
  return {
    leans: layers.map(
      (layer) =>
        blend(last.leans[layer], rest.leans[layer]) +
        (sway * (looseness[layer] ?? 0)) / total,
    ),
    sags: layers.map((layer) => blend(last.sags[layer], rest.sags[layer])),
  };
}

/** Like a table: the closer its legs are together, the more it wobbles. */
function findLooseness(barrels: Barrels, layer: number): number {
  const places = listSlots(barrels, layer).map(placeOf);
  if (places.length === 0) return 0;
  const width = Math.max(...places) - Math.min(...places);
  return 1 / (width + 2 * stackSizes.barrel.radius);
}

/** Where everything is while a stack looks like that. */
export interface StackShape {
  /** Where the barrels stand, the ground first. By their layer. */
  readonly floors: readonly Seat[];
  /** The bottoms of the boards, by the layer below them. */
  readonly boards: readonly Seat[];
  /** The top of the highest board. */
  readonly top: Seat;
}

export function shapeOf(barrels: Barrels, { leans }: Pose): StackShape {
  const { barrel, board } = stackSizes;
  const floors: Seat[] = [];
  const boards: Seat[] = [];
  let floor: Seat = { x: 0, y: 0, angle: 0 };
  for (const layer of layers) {
    floors.push(floor);
    const places = listSlots(barrels, layer).map(placeOf);
    const give = leans[layer] ?? 0;
    const top = moveFrom(floor, 0, barrel.height);
    // It tips over the edge on that side, so a gap opens on the other one.
    const edge =
      places.length === 0
        ? 0
        : give > 0
          ? Math.max(...places) + barrel.radius
          : Math.min(...places) - barrel.radius;
    const hinge = { ...moveFrom(top, edge, 0), angle: floor.angle + give };
    const bottom = moveFrom(hinge, -edge, 0);
    boards.push(bottom);
    floor = moveFrom(bottom, 0, board.height);
  }
  return { floors, boards, top: floor };
}
