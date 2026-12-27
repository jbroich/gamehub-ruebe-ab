import { Group, type Vector3 } from "three";

/** The number of a joint, and how strongly a point follows it. */
export type Pull = readonly [joint: number, share: number];

/** A graphics card adds up at most this many joints for each point. */
export const mostPulls = 4;

/**
 * Tells which joints move a point. The shares of all of them add up to 1. Where
 * two joints share a point, the surface bends softly instead of tearing apart.
 */
export type Grip = (point: Vector3) => readonly Pull[];

/** Everything in here follows joints. Points are relative to the baked root. */
export class Jointed extends Group {
  readonly gripAt: Grip;

  constructor(gripAt: Grip) {
    super();
    this.gripAt = gripAt;
  }
}
