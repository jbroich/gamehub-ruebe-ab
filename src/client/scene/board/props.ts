import { Euler, type Object3D, Quaternion } from "three";
import { cel, flat, type Paint } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addGroup,
  addPart,
  layDown,
  type Position,
  Thing,
} from "../ink/parts.ts";
import {
  createBall,
  createBox,
  createCylinder,
  createDisc,
  createSlab,
  type FlatPoint,
} from "../shapes/geometries.ts";

/** Everything the board needs besides the district and the gang. */

export const dieSize = 1.05;
const pipDistance = 0.28;
const pips: readonly (readonly FlatPoint[])[] = [
  [[0, 0]],
  [
    [-1, -1],
    [1, 1],
  ],
  [
    [-1, -1],
    [0, 0],
    [1, 1],
  ],
  [
    [-1, -1],
    [1, 1],
    [-1, 1],
    [1, -1],
  ],
  [
    [-1, -1],
    [1, 1],
    [-1, 1],
    [1, -1],
    [0, 0],
  ],
  [
    [-1, 0],
    [1, 0],
    [-1, 1],
    [1, -1],
    [-1, -1],
    [1, 1],
  ],
];

const quarter = Math.PI / 2;
/** How to turn the die, so that a number is on top. Opposite sides add up to 7. */
const turnsToTop: readonly (readonly [aroundX: number, aroundZ: number])[] = [
  [0, -quarter],
  [quarter, 0],
  [Math.PI, 0],
  [0, 0],
  [-quarter, 0],
  [0, quarter],
];
/** Everybody sees two sides besides the one on top. */
export const restingYaw = 0.45;
const dieTurn = new Quaternion().setFromEuler(new Euler(0, restingYaw, 0));

/** How the die lies on the ground when it shows this number, by the number. */
export const restingDice: readonly Quaternion[] = turnsToTop.map(([x, z]) =>
  dieTurn
    .clone()
    .multiply(new Quaternion().setFromEuler(new Euler(x, 0, 0)))
    .multiply(new Quaternion().setFromEuler(new Euler(0, 0, z))),
);

/**
 * Its origin is in the middle.
 * @param isShining Whether it is one that has just made up its mind.
 */
export function buildDie(isShining = false): Thing {
  const die = new Thing();
  const body = createBox(dieSize, dieSize, dieSize, 0.1);
  addPart(die, body, isShining ? flat(palette.acid) : cel(palette.bone));
  for (const [index, places] of pips.entries()) {
    const turn = turnsToTop[index];
    if (!turn) continue;
    const side = addGroup(die);
    // The number that this turn brings to the top is where the turn back leads.
    side.quaternion
      .setFromEuler(new Euler(turn[0], 0, 0))
      .multiply(new Quaternion().setFromEuler(new Euler(0, 0, turn[1])))
      .invert();
    for (const [x, z] of places) {
      const pip = createDisc(index === 0 ? 0.15 : 0.11, 20);
      layDown(
        addDecal(side, pip, flat(palette.ink), [
          x * pipDistance,
          // Just above the bone, or both would flicker.
          dieSize / 2 + 0.006,
          z * pipDistance,
        ]),
      );
    }
  }
  return die;
}

/** A torn pennant. Its origin is where the pole stands on the pad. */
export function buildFlag(color: string): Thing {
  const flag = new Thing();
  const pole = createCylinder(0.04, 0.04, 1.8, 10);
  addPart(flag, pole, cel(palette.bone), [0, 0.9, 0]);
  addPart(flag, createBall(0.075, 12, 8), cel(palette.acid), [0, 1.82, 0]);
  // Flies to the left, away from whoever stands in the middle of the pad.
  const cloth: FlatPoint[] = [
    [0, 0],
    [0, -0.66],
    [-0.5, -0.47],
    [-0.98, -0.54],
    [-0.72, -0.2],
    [-0.95, 0.12],
  ];
  addPart(flag, createSlab(cloth, 0.03), cel(color), [-0.03, 1.7, 0]);
  return flag;
}

/** Notes with a paper band around them */
export function buildBundle(): Thing {
  const bundle = new Thing();
  const green = cel("#8fae5d");
  addPart(bundle, createBox(0.52, 0.17, 0.27, 0.02), green);
  addPart(bundle, createBox(0.15, 0.185, 0.285, 0.01), cel(palette.bone));
  return bundle;
}

function addOctagon(
  parent: Object3D,
  radius: number,
  height: number,
  paint: Paint,
  position: Position,
): void {
  const plate = createCylinder(radius, radius, height, 8);
  const part = addPart(parent, plate, paint, position);
  part.rotation.y = Math.PI / 8;
  part.castShadow = false;
}

/** Shines out from below a pad that matters right now. */
export function buildRing(): Thing {
  const ring = new Thing();
  addOctagon(ring, 0.98, 0.05, flat(palette.acid), [0, 0.03, 0]);
  return ring;
}

/** A pad that swallows people looks like this. */
export function buildHole(): Thing {
  const hole = new Thing();
  const edge = createDisc(0.62, 8, Math.PI / 8);
  layDown(addDecal(hole, edge, flat(palette.red), [0, 0, 0]));
  const inside = createDisc(0.52, 8, Math.PI / 8);
  layDown(addDecal(hole, inside, flat(palette.ink), [0, 0.004, 0]));
  return hole;
}
