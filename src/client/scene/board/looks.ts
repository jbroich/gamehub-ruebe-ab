import { gang } from "../../../shared/gang.ts";
import { figureDesigns, type FigureName } from "../figures/cast.ts";
import type { FigureDesign } from "../figures/design.ts";

/** What the board has to know about the model of a figure. */
export interface Look {
  readonly name: FigureName;
  /** Of its flag */
  readonly color: string;
  /** In meters, from the middle of the body to whatever sticks out most */
  readonly halfWidth: number;
  /** In meters, up to the highest leaf */
  readonly height: number;
}

/** The page needs the same in `hud.css`. A test compares both. */
export const characterColors: Readonly<Record<FigureName, string>> = {
  KNARZ: "#c98a3a",
  ZUNDER: "#e5341c",
  BARON: "#a06ccb",
  SPLITTER: "#7da33c",
  LOCKE: "#5fd0c5",
  KOLBEN: "#f2b61a",
};

/** Arms hang down next to the shoulder, and bags next to the hand. */
const elbowRoom = 0.25;
const bagRoom = 0.2;

function measureHalfWidth(design: FigureDesign): number {
  const { shoulder, collar, pendulum, size } = design;
  const widest = Math.max(
    shoulder[0] + elbowRoom,
    collar ? collar.radius + collar.length : 0,
    pendulum ? Math.abs(pendulum.at[0]) + bagRoom : 0,
  );
  return widest * size;
}

/**
 * Finds out how the figures of a game look.
 * @param characters The position in `gang`, by the number of the figure
 */
export function findLooks(characters: readonly number[]): Look[] {
  return characters.map((character) => {
    const name = gang[character]?.id;
    if (!name) throw new Error(`There is no character ${character}`);
    const design = figureDesigns[name];
    const { crown, size } = design;
    return {
      name,
      color: characterColors[name],
      halfWidth: measureHalfWidth(design),
      height: (crown.at[1] + crown.length) * size,
    };
  });
}
