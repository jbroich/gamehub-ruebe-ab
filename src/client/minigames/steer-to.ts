import { idle, type Input } from "../../shared/movement.ts";

interface Place {
  readonly x: number;
  readonly z: number;
}

/**
 * The keys that lead from one place to another, as somebody at a keyboard would
 * press them. For demos, in which figures follow a script.
 */
export function steerTo(from: Place, to: Place, tolerance = 0.2): Input {
  const press = (way: number) =>
    Math.abs(way) > tolerance ? Math.sign(way) : 0;
  return { ...idle, x: press(to.x - from.x), z: press(to.z - from.z) };
}
