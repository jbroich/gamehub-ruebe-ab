import type { FigureName } from "../figures/cast.ts";

/**
 * How large the gang is in minigames, compared to the board. The rules give
 * every body a radius of half a meter, but on the board Knarz is almost two
 * meters wide. With these numbers, trunks and coats are about as wide as their
 * bodies, so that nobody sinks into a crate and nobody bumps into thin air. Only
 * arms and boots reach further. The gang keeps its look: compared to each other,
 * nobody grows or shrinks by more than a seventh.
 */
export const minigameScale: Readonly<Record<FigureName, number>> = {
  KNARZ: 0.58,
  ZUNDER: 0.66,
  BARON: 0.62,
  SPLITTER: 0.65,
  // Her handbag reaches as far as the fists of the others.
  LOCKE: 0.64,
  // His collar is wide, but higher than any crate.
  KOLBEN: 0.63,
};

/**
 * How far hands, bags and bellies get in the middle of a shove, in meters from
 * the center of the body, seen from above. Not everybody has long arms, and
 * Kolben prefers to use his belly.
 */
export const armLength: Readonly<Record<FigureName, number>> = {
  KNARZ: 0.96,
  ZUNDER: 1.35,
  BARON: 1,
  SPLITTER: 1.2,
  LOCKE: 1.19,
  KOLBEN: 0.5,
};
