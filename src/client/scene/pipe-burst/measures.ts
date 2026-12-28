import {
  directionOf,
  joints,
  pipeBurst,
} from "../../../shared/minigames/pipe-burst.ts";
import { palette } from "../ink/palette.ts";

/** Where things are that both the cellar and the water have to know. */

export const wallZ = -3.75;
/** On top of the pipes, through which one can see the water. */
export const slot = { y: 0.53, width: 0.34 } as const;
export const rail = { y: 2.72, z: joints[0]?.z ?? 0 } as const;
/** Where water leaves the spout, and where it falls into a pot. */
export const fall = { fromY: 1.62, toY: 0.72 } as const;

/** Runs in front of all drains and then along both sides to the tanks. */
export const gutter = {
  z: 1.12,
  sideX: 6.5,
  endZ: -1,
  width: 0.42,
} as const;

export const tank = {
  x: 7.05,
  z: -1.6,
  width: 1.3,
  depth: 1,
  /** Of the water in it. */
  fromY: 0.18,
  toY: 2.42,
} as const;

/** They differ in light and dark, like the names of the teams. */
export const teamColors = [
  { body: palette.bone, sign: palette.ink },
  { body: palette.ink, sign: palette.bone },
] as const;

export const waterColors = {
  light: "#4fd0ea",
  dark: "#1f8fb5",
  foam: "#f4fbff",
} as const;

/** The middle of a drain. The open end of the pipe rests above its rim. */
export function findDrain(pipe: number, side: -1 | 1) {
  const { x, z } = directionOf(side);
  const length = pipeBurst.pipeLength + 0.18;
  const joint = joints[pipe];
  return {
    x: (joint?.x ?? 0) + x * length,
    z: (joint?.z ?? 0) + z * length,
  };
}
