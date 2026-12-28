// A chain between a fixed anchor and somebody who runs around. It is always as
// short as possible, bends around every post that gets in its way, and only
// comes off again the same way.

import { round, type Bend } from "../movement.ts";

export interface Spot {
  readonly x: number;
  readonly z: number;
}

/** How much of a chain every half turn around a post takes. */
const halfTurnLength = 0.75;
/** What a knot takes. */
const knotLength = 1.1;

/** Moves the end of a chain, and returns how it bends afterwards. */
export function moveLeash(
  bends: readonly Bend[],
  anchor: Spot,
  posts: readonly Spot[],
  from: Spot,
  to: Spot,
): readonly Bend[] {
  const others = bends.slice(0, -1);
  const last = bends.at(-1);
  const previous = others.at(-1) ?? anchor;
  const turned = last && turnAround(last, previous, to);
  if (last && !turned) {
    // For a moment, the chain was straight, right past the post. From there, it
    // may already catch on the next one, but not on the same one again.
    const rest = posts.filter(({ x, z }) => x !== last.x || z !== last.z);
    return moveLeash(others, anchor, rest, extend(previous, last, to), to);
  }
  const known = turned ? [...others, turned] : bends;
  return [...known, ...catchPosts(turned ?? anchor, posts, from, to)];
}

/** Where the end of a chain was when it was straight and touched a post. */
function extend(pivot: Spot, post: Spot, to: Spot): Spot {
  const way = wayBetween(pivot, post);
  const share = lengthOf(wayBetween(pivot, to)) / lengthOf(way);
  return { x: pivot.x + way.x * share, z: pivot.z + way.z * share };
}

/** How a bend looks once the chain leads there. Nothing if it is none anymore. */
function turnAround(bend: Bend, previous: Spot, to: Spot): Bend | undefined {
  // Knots do not come off by themselves.
  if (bend.side === 0) return bend;
  const straight = wayBetween(previous, bend);
  const way = wayBetween(bend, to);
  const isEven = bend.halfTurns % 2 === 0;
  // Positive as long as the chain has not passed another half of a circle
  const turn = bend.side * (isEven ? 1 : -1) * cross(straight, way);
  if (turn >= 0) return bend;
  const isAhead = straight.x * way.x + straight.z * way.z > 0;
  const halfTurns = bend.halfTurns + (isAhead === isEven ? -1 : 1);
  return halfTurns < 0 ? undefined : { ...bend, halfTurns };
}

/** What gets in the way while the loose end of a chain sweeps the ground. */
function catchPosts(
  pivot: Spot,
  posts: readonly Spot[],
  from: Spot,
  to: Spot,
): readonly Bend[] {
  const [before, after] = [wayBetween(pivot, from), wayBetween(pivot, to)];
  const side = Math.sign(cross(before, after)) as Bend["side"];
  if (side === 0) return [];
  const [first] = posts
    .map((post) => ({ post, way: wayBetween(pivot, post) }))
    // Inside of the triangle that has just been swept. If the chain only touches
    // the post now, that already counts, or nobody would ever notice.
    .filter(
      ({ post, way }) =>
        side * cross(before, way) > 0 &&
        side * cross(way, after) >= 0 &&
        side * cross(wayBetween(from, to), wayBetween(from, post)) > 0,
    )
    // What it reaches first is what it bends around.
    .toSorted((one, other) => side * cross(other.way, one.way));
  if (!first) return [];
  const { x, z } = first.post;
  const rest = posts.filter((post) => post !== first.post);
  return [
    { x, z, side, halfTurns: 0 },
    ...catchPosts(first.post, rest, extend(pivot, first.post, to), to),
  ];
}

/** Everything of the chain up to the last bend, which nobody can move. */
export function measureFixedPart(bends: readonly Bend[], anchor: Spot): number {
  let length = 0;
  let from = anchor;
  for (const bend of bends) {
    length += lengthOf(wayBetween(from, bend));
    length += bend.halfTurns * halfTurnLength;
    if (bend.side === 0) length += knotLength;
    from = bend;
  }
  return length;
}

/** From the anchor over all bends to its end. */
export function listCorners(
  bends: readonly Bend[],
  anchor: Spot,
  end: Spot,
): readonly Spot[] {
  return [anchor, ...bends, end];
}

/** What two chains do that belong to different ends. */
export interface Chain {
  readonly bends: readonly Bend[];
  readonly anchor: Spot;
  readonly end: Spot;
}

/**
 * Whoever runs across the chain of somebody else gets stuck to it. Both chains
 * are knotted at that place until their ends are on their own sides again.
 */
export function tangle(
  one: Chain,
  other: Chain,
): readonly [readonly Bend[], readonly Bend[]] {
  const knots = [one, other].map(({ bends }) =>
    bends.find(({ side }) => side === 0),
  );
  if (knots.some(Boolean)) {
    const isLast = [one, other].every(({ bends }) => bends.at(-1)?.side === 0);
    if (!isLast) return [one.bends, other.bends];
    const first = { ...one, bends: one.bends.slice(0, -1) };
    const second = { ...other, bends: other.bends.slice(0, -1) };
    const isCrossing = findCrossing(first, second) !== undefined;
    return isCrossing ? [one.bends, other.bends] : [first.bends, second.bends];
  }
  const place = findCrossing(one, other);
  if (!place) return [one.bends, other.bends];
  const knot: Bend = { ...place, side: 0, halfTurns: 0 };
  return [
    [...one.bends, knot],
    [...other.bends, knot],
  ];
}

/** Where the loose ends of two chains cross. */
function findCrossing(one: Chain, other: Chain): Spot | undefined {
  const start = one.bends.at(-1) ?? one.anchor;
  const otherStart = other.bends.at(-1) ?? other.anchor;
  const way = wayBetween(start, one.end);
  const otherWay = wayBetween(otherStart, other.end);
  const slant = cross(way, otherWay);
  if (slant === 0) return undefined;
  const gap = wayBetween(start, otherStart);
  const share = cross(gap, otherWay) / slant;
  const otherShare = cross(gap, way) / slant;
  const isOnBoth = share > 0 && share < 1 && otherShare > 0 && otherShare < 1;
  if (!isOnBoth) return undefined;
  return {
    x: round(start.x + way.x * share),
    z: round(start.z + way.z * share),
  };
}

/**
 * Whether somebody got from one side of a chain to the other one within a step,
 * no matter which of them has moved.
 * @param spare So much of the chain next to its end does not count.
 */
export function hasCrossed(
  cornersBefore: readonly Spot[],
  corners: readonly Spot[],
  before: Spot,
  after: Spot,
  spare: number,
): boolean {
  // While it catches on something, nobody can say which part was where.
  if (cornersBefore.length !== corners.length) return false;
  return corners.slice(1).some((end, index) => {
    const start = corners[index] as Spot;
    const startBefore = cornersBefore[index] as Spot;
    const endBefore = cornersBefore[index + 1] as Spot;
    const wayBefore = wayBetween(startBefore, endBefore);
    const way = wayBetween(start, end);
    const sideBefore = cross(wayBefore, wayBetween(startBefore, before));
    const reached = wayBetween(start, after);
    const side = cross(way, reached);
    if (Math.sign(side) === Math.sign(sideBefore)) return false;
    const length = lengthOf(way);
    const along = (reached.x * way.x + reached.z * way.z) / length;
    const isLast = index === corners.length - 2;
    return along > 0 && along < length - (isLast ? spare : 0);
  });
}

function wayBetween(from: Spot, to: Spot): Spot {
  return { x: to.x - from.x, z: to.z - from.z };
}

function lengthOf({ x, z }: Spot): number {
  return Math.sqrt(x * x + z * z);
}

/** Its sign says on which side of the first way the second one leads. */
function cross(one: Spot, other: Spot): number {
  return one.x * other.z - one.z * other.x;
}
