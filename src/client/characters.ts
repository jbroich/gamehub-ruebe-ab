import type { CSSProperties } from "react";
import { gang } from "../shared/gang.ts";
import type { PlayerView } from "../shared/messages.ts";

export type CharacterName = (typeof gang)[number]["id"];

/**
 * By these, everybody finds a character again: on its card, its name, its flags
 * and its marker. This is the only place that knows them.
 */
const colors: Readonly<Record<CharacterName, string>> = {
  KNARZ: "#c98a3a",
  ZUNDER: "#e5341c",
  BARON: "#a06ccb",
  SPLITTER: "#7da33c",
  LOCKE: "#5fd0c5",
  KOLBEN: "#f2b61a",
};

/**
 * Which of the gang a figure of the board or of a minigame is, by the position
 * in `gang`. Looks, names and colors depend on it, the rules never do.
 */
export function characterOf(
  players: readonly PlayerView[],
  figure: number,
): number {
  const player = players.find((other) => other.figure === figure);
  return player?.character ?? figure;
}

/** @param character By the position in `gang`, like everywhere in here. */
export function characterNameOf(character: number): CharacterName {
  const member = gang[character];
  if (!member) throw new Error(`There is no character ${character}`);
  return member.id;
}

/** The names of all of them, by the same position. */
export const characterNames: readonly CharacterName[] = gang.map(
  ({ id }) => id,
);

export function colorOf(character: number): string {
  return colors[characterNameOf(character)];
}

/** Lets styles use the color of a character as `var(--figure)`. */
export function figureStyleOf(character: number): CSSProperties {
  return { "--figure": colorOf(character) } as CSSProperties;
}
