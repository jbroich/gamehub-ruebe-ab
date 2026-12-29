import {
  type ChainPlace,
  findChainPlace,
  findSwing,
  planRow,
  type SausageRopeDetails,
} from "../../../shared/minigames/sausage-rope.ts";

/** Lengths in meters that the scene and the flat picture share. */
export const chainShape = {
  /** From whoever stands at the end of the row to the hands of a cook. */
  handDistance: 1.6,
  handHeight: 2.35,
  /** How far the middle swings up, down, and to the back and the front. */
  up: 2.3,
  down: 2.13,
  depth: 2.45,
  /** Half as thick as a sausage. */
  radius: 0.2,
} as const;

/**
 * Where a chain waits that nobody swings: the first one in the hands of the
 * cooks, and the second one on the wall, where it looks like all the others.
 */
const rests = [
  { height: 3.85, depth: -1.5, sag: 0.35 },
  { height: 4.35, depth: -4.4, sag: 1.05 },
] as const;
const samples = 48;

export interface ChainPoint {
  x: number;
  y: number;
  z: number;
}

export function findHandX(figureCount: number): number {
  return planRow(figureCount).halfWidth + chainShape.handDistance;
}

/**
 * How much of the swing arrives there, from the hands to the middle. Flat over
 * the whole row, so that everybody has to jump at the same time.
 */
function bulgeAt(share: number): number {
  return 1 - share ** 6;
}

/** @param share From -1, the left hand, to 1, the right one. */
export function findChainPoint(
  figureCount: number,
  chain: 0 | 1,
  { depth, height, bulge }: ChainPlace,
  share: number,
): ChainPoint {
  const { handHeight, up, down, depth: reach } = chainShape;
  const x = share * findHandX(figureCount);
  const part = bulgeAt(share);
  // The hands help a bit, and those of two chains never touch each other.
  const beside = chain === 0 ? 0.32 : -0.32;
  const swung = {
    y:
      handHeight +
      0.3 * height +
      part * (height * (height > 0 ? up : down) - 0.3 * height),
    z: beside * (1 - part) + depth * (0.35 + part * (reach - 0.35)),
  };
  const rest = rests[chain];
  const waiting = {
    y: rest.height - rest.sag * (1 - share * share),
    z: chain === 0 ? rest.depth * (0.5 + 0.5 * part) : rest.depth,
  };
  return {
    x,
    y: waiting.y + (swung.y - waiting.y) * bulge,
    z: waiting.z + (swung.z - waiting.z) * bulge,
  };
}

/** Points that are equally far away from each other, however it hangs. */
export function sampleChain(
  figureCount: number,
  chain: 0 | 1,
  place: ChainPlace,
  count: number,
): ChainPoint[] {
  const points = Array.from({ length: samples + 1 }, (_, index) =>
    findChainPoint(figureCount, chain, place, (index / samples) * 2 - 1),
  );
  const lengths = [0];
  points.slice(1).forEach((point, index) => {
    const before = points[index] as ChainPoint;
    const way = Math.hypot(
      point.x - before.x,
      point.y - before.y,
      point.z - before.z,
    );
    lengths.push((lengths[index] ?? 0) + way);
  });
  const total = lengths.at(-1) ?? 0;
  let part = 1;
  return Array.from({ length: count }, (_, index) => {
    const wanted = (index / (count - 1)) * total;
    while (part < samples && (lengths[part] ?? 0) < wanted) part++;
    const [from, to] = [points[part - 1], points[part]] as [
      ChainPoint,
      ChainPoint,
    ];
    const [start, end] = [lengths[part - 1] ?? 0, lengths[part] ?? 1];
    const share = end > start ? (wanted - start) / (end - start) : 0;
    return {
      x: from.x + (to.x - from.x) * share,
      y: from.y + (to.y - from.y) * share,
      z: from.z + (to.z - from.z) * share,
    };
  });
}

const resting: ChainPlace = { depth: 0, height: 1, bulge: 0, isWaiting: true };

/** Where a chain is at a moment. Without any swing, it still hangs around. */
export function findPlaceOf(
  details: SausageRopeDetails,
  chain: 0 | 1,
  step: number,
): ChainPlace {
  const swing = findSwing(details, chain, step);
  return swing ? findChainPlace(swing, step) : resting;
}

/** All sweeps between two moments, for whatever has to be told about them. */
export function findSweeps(
  { swings }: SausageRopeDetails,
  before: number,
  now: number,
) {
  return swings.flatMap(({ fall, chain }) =>
    fall && fall.to > before && fall.to <= now ? [{ ...fall, chain }] : [],
  );
}
