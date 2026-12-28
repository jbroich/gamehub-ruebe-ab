import {
  type Cellar,
  findCellar,
  pipeBurst,
} from "../../../shared/minigames/pipe-burst.ts";
import { palette } from "../ink/palette.ts";

/** Where things are that both the cellar and the water have to know. */
export interface Measures extends Cellar {
  /** How much larger everything is than with four figures. */
  readonly size: number;
  readonly wallZ: number;
}

const { pipeLength: smallestLength } = findCellar(4);

export function measureCellar(figureCount: number): Measures {
  const cellar = findCellar(figureCount);
  const { center, halfDepth } = cellar.arena;
  return {
    ...cellar,
    size: cellar.pipeLength / smallestLength,
    wallZ: center.z - halfDepth - 0.35,
  };
}

/** The middle of the pipe above the ground, and where one can look into it. */
export const pipeY = pipeBurst.pipeRadius + 0.04;
export const slot = { y: pipeY + 0.6, width: 0.56 } as const;

/** The water in a tank. As high as a house, at least for a radish. */
export const tankLevels = { fromY: 0.25, toY: 4 } as const;

/** By the teams. They differ in light and dark, like their names. */
export const teamColors = [
  { body: palette.bone, sign: palette.ink },
  { body: palette.ink, sign: palette.bone },
] as const;

export const waterColors = {
  light: "#4fd0ea",
  dark: "#1f8fb5",
  foam: "#f4fbff",
} as const;
