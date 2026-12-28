import { type Object3D, Vector3 } from "three";
import type { Ingredient } from "../../../shared/minigames/last-order.ts";
import { cel, flat, type Paint } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, addThing } from "../ink/parts.ts";
import {
  createBall,
  createBox,
  createCylinder,
  createDisc,
  createSlab,
  createTube,
  type FlatPoint,
} from "../shapes/geometries.ts";

/**
 * Everything the kitchen has left, about half a meter wide and seen from the
 * front, because that is how it appears on the slips. With `ghost`, only the
 * shape is there: that is what somebody still needs.
 */
export type BuildFood = (food: Object3D, ghost?: Paint) => void;

const fishOutline: readonly FlatPoint[] = [
  [-0.34, 0.02],
  [-0.2, 0.13],
  [0.02, 0.15],
  [0.18, 0.05],
  [0.34, 0.17],
  [0.29, 0],
  [0.34, -0.15],
  [0.18, -0.04],
  [0, -0.13],
  [-0.22, -0.1],
];

function buildFish(food: Object3D, ghost?: Paint): void {
  const body = createSlab(fishOutline, 0.12);
  addPart(food, body, ghost ?? cel("#4f9fc4"), [0, 0, -0.06]);
  if (ghost) return;
  const belly = fishOutline.map(([x, y]): FlatPoint => [
    x * 0.72 - 0.02,
    Math.min(0.01, y) * 0.72 - 0.01,
  ]);
  addDecal(food, createSlab(belly, 0.004), cel("#cfe6ea"), [0, 0, 0.062]);
  addDecal(food, createDisc(0.036, 12), cel(palette.bone), [-0.2, 0.045, 0.07]);
  addDecal(food, createDisc(0.016, 8), cel(palette.ink), [-0.2, 0.045, 0.073]);
}

function buildCheese(food: Object3D, ghost?: Paint): void {
  const wedge: readonly FlatPoint[] = [
    [-0.32, -0.17],
    [0.32, -0.17],
    [0.32, 0.18],
  ];
  const paint = ghost ?? cel("#f4c22a");
  addPart(food, createSlab(wedge, 0.2), paint, [0, 0, -0.1]);
  if (ghost) return;
  for (const [x, y, size] of [
    [0.2, 0, 0.055],
    [0.02, -0.08, 0.045],
    [0.22, -0.11, 0.032],
    [-0.13, -0.125, 0.028],
  ] as const) {
    addDecal(food, createDisc(size, 14), cel("#b9801a"), [x, y, 0.105]);
  }
}

function buildEgg(food: Object3D, ghost?: Paint): void {
  const outline = [0.3, 0.24, 0.33, 0.27, 0.22, 0.31, 0.29, 0.21, 0.28];
  const white = outline.map((reach, corner): FlatPoint => {
    const angle = (corner / outline.length) * 2 * Math.PI;
    return [Math.cos(angle) * reach * 1.08, Math.sin(angle) * reach * 0.78];
  });
  const paint = ghost ?? cel("#fbf6e8");
  addPart(food, createSlab(white, 0.06), paint, [0, 0, -0.03]);
  if (ghost) {
    // Without its yolk, nobody would know what that is.
    addDecal(food, createDisc(0.12, 18), cel("#a08f68"), [0.02, 0.01, 0.04]);
    return;
  }
  const yolk = createBall(0.125, 18, 12);
  addPart(food, yolk, cel("#f59a1c"), [0.02, 0.01, 0.03]).scale.z = 0.6;
}

function buildBread(food: Object3D, ghost?: Paint): void {
  const paint = ghost ?? cel("#b9752f");
  const loaf = addPart(food, createBall(0.3, 20, 14), paint, [0, -0.02, 0]);
  loaf.scale.set(1.12, 0.6, 0.62);
  if (ghost) return;
  for (const x of [-0.15, 0, 0.15]) {
    const cut = createBox(0.045, 0.2, 0.03, 0.01);
    const place = [x, 0.045, 0.165 - Math.abs(x) * 0.12] as const;
    const part = addPart(food, cut, cel("#f0d6a0"), place);
    part.rotation.set(-0.5, 0, -0.5);
  }
}

function buildSausage(food: Object3D, ghost?: Paint): void {
  const bend = [-1, -0.5, 0, 0.5, 1].map(
    (at) => new Vector3(at * 0.25, 0.1 * at * at - 0.05, 0),
  );
  const paint = ghost ?? cel("#cf3f24");
  const shape = { radius: 0.098, segments: 12, sides: 12 };
  addPart(food, createTube(bend, shape), paint);
  for (const end of [0, 4]) {
    const tip = createBall(0.098, 12, 9);
    addPart(food, tip, paint, (bend[end] as Vector3).toArray());
  }
}

function buildBottle(food: Object3D, ghost?: Paint): void {
  const glass = ghost ?? cel("#3f8f4a");
  addPart(food, createCylinder(0.12, 0.13, 0.32, 18), glass, [0, -0.1, 0]);
  addPart(food, createCylinder(0.045, 0.12, 0.1, 18), glass, [0, 0.11, 0]);
  addPart(food, createCylinder(0.045, 0.045, 0.13, 12), glass, [0, 0.21, 0]);
  if (ghost) return;
  addPart(
    food,
    createCylinder(0.055, 0.055, 0.05, 12),
    cel(palette.red),
    [0, 0.29, 0],
  );
  const label = createCylinder(0.134, 0.134, 0.14, 18);
  addPart(food, label, cel(palette.bone), [0, -0.1, 0]);
}

export const foodBuilders: Readonly<Record<Ingredient, BuildFood>> = {
  FISH: buildFish,
  CHEESE: buildCheese,
  EGG: buildEgg,
  BREAD: buildBread,
  SAUSAGE: buildSausage,
  BOTTLE: buildBottle,
};

/** How large the boards above the crates are. */
const signSize = { width: 1.5, height: 1 } as const;

/** A board with a picture of what lies below it. */
export function buildFoodSign(sign: Object3D, kind: Ingredient): void {
  const { width, height } = signSize;
  addPart(sign, createBox(width, height, 0.08, 0.03), cel(palette.ink));
  const board = createBox(width - 0.12, height - 0.12, 0.04, 0.02);
  addPart(sign, board, cel(palette.bone), [0, 0, 0.04]);
  const food = addThing(sign, [0, 0, 0.1]);
  food.scale.set(1.5, 1.5, 0.5);
  foodBuilders[kind](food);
}

/** Around the boards of whatever the own player still needs. */
export function buildSignGlow(glow: Object3D): void {
  const { width, height } = signSize;
  const frame = createBox(width + 0.3, height + 0.3, 0.05, 0.05);
  addPart(glow, frame, flat(palette.acid), [0, 0, -0.06]);
}
