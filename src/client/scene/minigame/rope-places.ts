import type { FigureName } from "../figures/cast.ts";

/**
 * Where a rope has to hang so that it runs through the fists of whoever does
 * `HAUL`, in minigames and seen from the figure. Next to the face, because
 * nobody wants to look at a rope.
 */
export const ropePlaces: Readonly<
  Record<FigureName, { readonly x: number; readonly z: number }>
> = {
  KNARZ: { x: 0.44, z: 0.46 },
  ZUNDER: { x: 0.32, z: 0.36 },
  BARON: { x: 0.32, z: 0.38 },
  SPLITTER: { x: 0.32, z: 0.34 },
  LOCKE: { x: 0.36, z: 0.42 },
  KOLBEN: { x: 0.32, z: 0.4 },
};
