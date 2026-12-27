import type { CSSProperties } from "react";
import { colorOf } from "../looks.ts";

/** Lets styles use the color of a character as `var(--figure)`. */
export function figureStyleOf(character: number): CSSProperties {
  return { "--figure": colorOf(character) } as CSSProperties;
}
