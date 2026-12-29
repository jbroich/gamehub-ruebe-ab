import { Euler, type Group, type Object3D, Quaternion, Vector3 } from "three";
import { paintPortrait } from "../../minigames/frame/paint-portrait.ts";
import type { FigureName } from "../figures/cast.ts";
import { cel, type Drawing, flat, type Paint } from "../ink/paint.ts";
import { padHeight, padRadius } from "../district/pads.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addGroup,
  addPart,
  addRod,
  layDown,
  type Position,
  Thing,
} from "../ink/parts.ts";
import {
  createBox,
  createCone,
  createCylinder,
  createDisc,
  createPanel,
  createSlab,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { writeStencil } from "../shapes/stencil.ts";
import type { Look } from "./looks.ts";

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

/** What stands on a turf that belongs to somebody, in both of its versions. */
export interface TurfSign {
  readonly flag: Group;
  /** The same flag on top of a watchtower */
  readonly tower: Group;
  /** Below the pad, so that it stands out in the color of its owner. */
  readonly plate: Group;
}

/** Who a sign is about */
type Owner = Pick<Look, "name" | "color">;

/** Their origin is where the pole stands on the pad. */
export function buildTurfSign(owner: Owner, isOwn = false): TurfSign {
  const { color } = owner;
  // Never both at once, so they share the number for their outline.
  const sign = new Thing();
  const flag = addGroup(sign);
  flag.scale.setScalar(1.18);
  addBanner(flag, owner);
  const tower = addGroup(sign);
  addWatchtower(tower, color);
  const roof = addGroup(tower, [0, 1.36, 0]);
  roof.scale.setScalar(0.74);
  addBanner(roof, owner);
  const plate = addGroup(sign);
  const edge = isOwn ? palette.bone : palette.ink;
  // Only a rim, or whoever has the same color and stands there would drown in it.
  addOctagon(plate, isOwn ? 1.2 : 1.15, 0.02, flat(edge), [0, 0.03, 0]);
  addOctagon(plate, 1.08, 0.02, flat(color), [0, 0.038, 0]);
  return { flag, tower, plate };
}

/** Torn, like everything else, and with the face of whoever owns the place. */
function addBanner(parent: Object3D, { name, color }: Owner): void {
  const pole = createCylinder(0.045, 0.055, 2.15, 10);
  addPart(parent, pole, cel(palette.oldWood), [0, 1.07, -0.05]);
  const beam = createBox(1.22, 0.08, 0.08, 0.02);
  addPart(parent, beam, cel(palette.plank), [0, 2.02, 0]).rotation.z = 0.05;
  const cloth: FlatPoint[] = [
    [-0.5, 1.98],
    [0.5, 2.03],
    [0.53, 1.02],
    [0.3, 0.86],
    [0.17, 0.98],
    [-0.08, 0.8],
    [-0.26, 0.97],
    [-0.52, 0.88],
  ];
  addPart(parent, createSlab(cloth, 0.03), cel(color), [0, 0, 0.03]);
  const face = cel("#ffffff", { drawing: createPoster(name, color) });
  addDecal(parent, createPanel(0.94, 0.94), face, [0, 1.5, 0.064]);
}

/** Sprayed onto the banner in a hurry: a face, and what it wants to say. */
function createPoster(name: FigureName, color: string): Drawing {
  return {
    width: 384,
    height: 384,
    draw(context) {
      context.fillStyle = color;
      context.fillRect(0, 0, 384, 384);
      context.fillStyle = palette.bone;
      context.fillRect(20, 20, 344, 344);
      const portrait = document.createElement("canvas");
      portrait.width = portrait.height = 288;
      const paper = portrait.getContext("2d");
      if (paper) paintPortrait(paper, name, 288, palette.bone);
      context.drawImage(portrait, 72, 24, 240, 240);
      context.lineJoin = context.lineCap = "round";
      context.strokeStyle = palette.ink;
      writeStencil(context, "MEINS!", {
        x: 192,
        y: 280,
        height: 66,
        weight: 0.2,
      });
    },
  };
}

/** Nailed together from whatever was lying around, with a roof in the color. */
function addWatchtower(tower: Object3D, color: string): void {
  const wood = cel(palette.plank);
  const darkWood = cel(palette.oldWood);
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const;
  for (const [x, z] of corners) {
    const foot = new Vector3(x * 0.36, 0, z * 0.3);
    const floor = new Vector3(x * 0.25, 0.75, z * 0.22);
    addRod(tower, foot, floor, 0.05, darkWood);
    const eaves = new Vector3(x * 0.27, 1.32, z * 0.24);
    addRod(tower, floor, eaves, 0.035, darkWood);
  }
  const brace = createBox(0.78, 0.09, 0.04, 0.01);
  for (const turn of [0.72, -0.72]) {
    addPart(tower, brace, wood, [0, 0.36, 0.3]).rotation.z = turn;
  }
  addPart(tower, createBox(0.72, 0.08, 0.66, 0.02), wood, [0, 0.78, 0]);
  const railing = createBox(0.72, 0.2, 0.05, 0.01);
  addPart(tower, railing, cel(color), [0, 0.95, 0.31]).rotation.z = 0.05;
  addPart(tower, railing, cel(color), [0, 0.95, -0.31]);
  const side = createBox(0.05, 0.2, 0.6, 0.01);
  for (const x of [-0.34, 0.34]) {
    addPart(tower, side, cel(color), [x, 0.95, 0]);
  }
  const roof = addPart(tower, createCone(0.62, 0.42, 4), cel(color));
  roof.position.set(0, 1.52, 0);
  roof.rotation.set(0.04, Math.PI / 4, -0.05);
}

/** Notes with a paper band around them */
export function buildBundle(): Thing {
  const bundle = new Thing();
  const green = cel("#8fae5d");
  addPart(bundle, createBox(0.52, 0.17, 0.27, 0.02), green);
  addPart(bundle, createBox(0.15, 0.185, 0.285, 0.01), cel(palette.bone));
  return bundle;
}

const collarHeight = padHeight - 0.02;
/** From the middle to a corner, compared to `padRadius` */
const collarReach = padRadius + 0.15;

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

/**
 * Shines around a pad that matters right now, like a collar. It is almost as
 * high as the pad: flat on the ground, it would seem to lie beside it from the
 * low angle of the camera. It ends before the pads next to it begin.
 */
export function buildRing(): Thing {
  const ring = new Thing();
  addOctagon(ring, collarReach, collarHeight, flat(palette.acid), [
    0,
    collarHeight / 2,
    0,
  ]);
  return ring;
}

/** A pad that swallows people looks like this. */
export function buildHole(): Thing {
  const hole = new Thing();
  const edge = createDisc(0.82, 8, Math.PI / 8);
  layDown(addDecal(hole, edge, flat(palette.red), [0, 0, 0]));
  const inside = createDisc(0.7, 8, Math.PI / 8);
  layDown(addDecal(hole, inside, flat(palette.ink), [0, 0.004, 0]));
  return hole;
}
