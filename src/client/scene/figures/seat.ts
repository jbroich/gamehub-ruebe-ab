import { figureDesigns, type FigureName } from "./cast.ts";

/** How far a figure sinks into whatever it sits on. */
const sinking = 0.06;

/**
 * How high above its feet a figure is that sits on something, for `RIDE`, `DRIVE`
 * and `ROW`. Everybody has legs of another length, and nobody floats.
 * @param scale Compared to the size on the board.
 */
export function seatHeightOf(name: FigureName, scale: number): number {
  const { body, size } = figureDesigns[name];
  const lowest = body.profile[0]?.[1] ?? 0;
  return (lowest + sinking) * size * scale;
}
