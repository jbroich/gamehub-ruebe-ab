import { gang } from "../../../shared/gang.ts";
import {
  figureDesigns,
  type FigureName,
  figureNames,
} from "../figures/cast.ts";

/** What the board has to know about the model of a figure. */
export interface Look {
  readonly name: FigureName;
  /** Of its flag, the same as in `hud.css` */
  readonly color: string;
  /** In meters, from the middle of the body to the elbow */
  readonly halfWidth: number;
  /** In meters, up to the highest leaf */
  readonly height: number;
}

/** By the `id` of the character, so that a name and its flag belong together. */
export const characterColors: Readonly<Record<string, string>> = {
  KNARZ: "#c98a3a",
  ZUNDER: "#e5341c",
  BARON: "#a06ccb",
  SPLITTER: "#7da33c",
  // Chosen before anybody drew them, so that nobody is without a color.
  LOCKE: "#8fc7d6",
  KOLBEN: "#f2c230",
};

/** Arms hang down next to the shoulder. */
const elbowRoom = 0.25;

/**
 * Finds out how the figures of a game look. Whoever has no model yet is played
 * by one of the others, so that the game goes on.
 * @param characters The position in `gang`, by the number of the figure
 */
export function findLooks(characters: readonly number[]): Look[] {
  return characters.map((character, figure) => {
    const id = gang[character]?.id;
    const standIn = figureNames[figure % figureNames.length] ?? "KNARZ";
    const name = figureNames.find((known) => known === id) ?? standIn;
    const { shoulder, crown, size } = figureDesigns[name];
    return {
      name,
      color: characterColors[id ?? name] ?? characterColors[name] ?? "",
      halfWidth: (shoulder[0] + elbowRoom) * size,
      height: (crown.at[1] + crown.length) * size,
    };
  });
}
