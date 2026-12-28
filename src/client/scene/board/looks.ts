import { characterNameOf, colorOf } from "../../characters.ts";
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

/**
 * On the board, the gang is smaller than in the minigames, or nobody would see
 * the pads below their feet.
 */
export const boardScale = 0.9;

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
  return widest * size * boardScale;
}

/**
 * Finds out how the figures of a game look.
 * @param characters The position in `gang`, by the number of the figure
 */
export function findLooks(characters: readonly number[]): Look[] {
  return characters.map((character) => {
    const name = characterNameOf(character);
    const design = figureDesigns[name];
    const { crown, size } = design;
    return {
      name,
      color: colorOf(character),
      halfWidth: measureHalfWidth(design),
      height: (crown.at[1] + crown.length) * size * boardScale,
    };
  });
}
