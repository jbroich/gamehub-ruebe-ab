import { bodyRadius } from "../../../shared/movement.ts";

/** Within this distance of a crate or barrel, a pawn gradually goes along. */
const gradualDepth = 1;

/**
 * How much something on a belt takes a pawn along, from 0 to 1. A crate that
 * only passes by carries nobody.
 * @param besides How far the pawn is from its sides. Negative in between.
 * @param before How far it is from its front or back.
 */
export function findRideShare(besides: number, before: number): number {
  return fade(besides, bodyRadius) * fade(before - bodyRadius, gradualDepth);
}

/** From 1 for no distance at all to 0 for the whole length. */
function fade(distance: number, length: number): number {
  return Math.min(1, Math.max(0, 1 - distance / length));
}
