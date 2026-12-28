// What everything has in common that stands on something else and may fall. There
// is no physics engine: what leans is a chain of rigid pieces, and what sways is
// a single pendulum. Both run on the server and on every page, step by step.

import { stepsPerSecond } from "../movement.ts";
import { cosineOf, sineOf } from "./trigonometry.ts";

/** A place on something that leans, such as the middle of its top. */
export interface Seat {
  readonly x: number;
  readonly y: number;
  /** Positive if it leans to the right. */
  readonly angle: number;
}

/** Moves along a surface by `x` and away from it by `y`. */
export function moveFrom(seat: Seat, x: number, y: number): Seat {
  const [sine, cosine] = [sineOf(seat.angle), cosineOf(seat.angle)];
  return {
    x: seat.x + x * cosine + y * sine,
    y: seat.y - x * sine + y * cosine,
    angle: seat.angle,
  };
}

/** How far something is bent to the right, in radians, and how fast it moves. */
export interface Sway {
  readonly sway: number;
  /** Per second. */
  readonly swaySpeed: number;
}

/**
 * Lets something sway for one step.
 * @param options.goal Where it would come to rest.
 * @param options.frequency How often it swings back and forth per second.
 * @param options.damping Which share of its speed it loses per second.
 */
export function swing(
  { sway, swaySpeed }: Sway,
  options: {
    readonly goal: number;
    readonly frequency: number;
    readonly damping: number;
  },
): Sway {
  const { goal, frequency, damping } = options;
  const pace = 2 * Math.PI * frequency;
  const pull = pace * pace * (goal - sway) - 2 * damping * swaySpeed;
  // The new speed already counts for this step. Otherwise it would swing up.
  const nextSpeed = swaySpeed + pull / stepsPerSecond;
  return {
    sway: roundFinely(sway + nextSpeed / stepsPerSecond),
    swaySpeed: roundFinely(nextSpeed),
  };
}

/** Like the numbers of a pawn, so that both sides go on from the same ones. */
export function roundFinely(value: number): number {
  return Math.round(value * 1e6) / 1e6 + 0;
}
