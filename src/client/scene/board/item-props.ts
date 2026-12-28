import { type Object3D, Vector3 } from "three";
import type { ItemKind } from "../../../shared/board.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addGroup,
  addPart,
  addRod,
  layDown,
  Thing,
} from "../ink/parts.ts";
import {
  createBox,
  createCutout,
  createCylinder,
  createDisc,
  createRing,
  createSlab,
  createTube,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { buildDie } from "./props.ts";

/** What the kiosk sells. Every item stands on its origin. */

function addThirdDie(item: Object3D): void {
  const die = addGroup(item, [0, 0.3, 0]);
  die.scale.setScalar(0.5);
  die.rotation.y = 0.45;
  die.add(...buildDie().children);
}

function addPadlock(lock: Object3D): void {
  const shackle = createTube(
    [
      new Vector3(-0.17, 0.3, 0),
      new Vector3(-0.17, 0.56, 0),
      new Vector3(0, 0.72, 0),
      new Vector3(0.17, 0.56, 0),
      new Vector3(0.17, 0.3, 0),
    ],
    { radius: 0.05, segments: 24, sides: 10 },
  );
  addPart(lock, shackle, cel(palette.steel));
  const body = createBox(0.56, 0.44, 0.2, 0.05);
  addPart(lock, body, cel(palette.acid), [0, 0.22, 0]);
  addDecal(lock, createDisc(0.065, 14), flat(palette.ink), [0, 0.27, 0.106]);
  const slot: FlatPoint[] = [
    [-0.03, 0.26],
    [0.03, 0.26],
    [0.055, 0.1],
    [-0.055, 0.1],
  ];
  addDecal(lock, createCutout(slot), flat(palette.ink), [0, 0, 0.106]);
}

function addCrowbar(crowbar: Object3D): void {
  const bar = addGroup(crowbar, [0, 0.42, 0]);
  bar.rotation.z = -0.62;
  const red = cel(palette.red);
  addRod(bar, new Vector3(0, -0.5, 0), new Vector3(0, 0.36, 0), 0.05, red);
  const hook = createTube(
    [
      new Vector3(0, 0.34, 0),
      new Vector3(0.02, 0.48, 0),
      new Vector3(0.14, 0.55, 0),
      new Vector3(0.27, 0.46, 0),
    ],
    { radius: 0.05, segments: 16, sides: 10 },
  );
  addPart(bar, hook, red);
  const claw = createBox(0.2, 0.05, 0.13, 0.02);
  addPart(bar, claw, cel(palette.steel), [0.31, 0.4, 0]).rotation.z = -0.85;
  const wedge = createBox(0.14, 0.2, 0.05, 0.02);
  addPart(bar, wedge, cel(palette.steel), [0, -0.55, 0]);
}

/** Drives towards +x, with whoever stands on it leaning on the handles. */
function addHandCart(cart: Object3D): void {
  const blue = cel(palette.blue);
  for (const side of [-0.28, 0.28]) {
    const foot = new Vector3(-0.28, 0.24, side);
    const top = new Vector3(-0.62, 1.6, side);
    addRod(cart, foot, top, 0.045, blue);
    addRod(
      cart,
      top,
      new Vector3(-0.86, 1.64, side),
      0.06,
      cel(palette.rubber),
    );
    const wheel = createRing(0.17, 0.07, 10);
    addPart(cart, wheel, cel(palette.rubber), [-0.36, 0.24, side * 1.45]);
  }
  for (const height of [0.55, 0.95, 1.35]) {
    const x = -0.28 - ((height - 0.24) / 1.36) * 0.34;
    const [from, to] = [-0.28, 0.28].map((z) => new Vector3(x, height, z));
    if (from && to) addRod(cart, from, to, 0.03, blue);
  }
  const plate = createBox(0.72, 0.06, 0.72, 0.02);
  addPart(cart, plate, cel(palette.steel), [0.06, 0.12, 0]);
}

function addSmallCart(item: Object3D): void {
  const cart = addGroup(item, [0.12, 0, 0]);
  cart.scale.setScalar(0.52);
  cart.rotation.y = -0.5;
  addHandCart(cart);
}

function addGlue(glue: Object3D): void {
  const bucket = createCylinder(0.27, 0.21, 0.42, 24);
  addPart(glue, bucket, cel(palette.slate), [0, 0.21, 0]);
  const rim = createRing(0.27, 0.025, 8, 28);
  addPart(glue, rim, cel(palette.steel), [0, 0.42, 0]).rotation.x = Math.PI / 2;
  layDown(addDecal(glue, createDisc(0.25, 24), flat("#dfeab0"), [0, 0.425, 0]));
  // Some of it has already run down the side.
  const drip = createBox(0.12, 0.26, 0.05, 0.02);
  addPart(glue, drip, cel("#dfeab0"), [-0.08, 0.3, 0.24]).rotation.x = -0.14;
  const brush = addGroup(glue, [0.1, 0.46, 0]);
  brush.rotation.z = -0.42;
  const wood = cel(palette.palePlank);
  addRod(brush, new Vector3(0, 0, 0), new Vector3(0, 0.44, 0), 0.04, wood);
  addPart(brush, createBox(0.17, 0.12, 0.08, 0.02), cel(palette.rust));
}

/** Adds an item to something, as a part of it. */
export const addItem: Readonly<Record<ItemKind, (parent: Object3D) => void>> = {
  THIRD_DIE: addThirdDie,
  PADLOCK: addPadlock,
  CROWBAR: addCrowbar,
  HAND_CART: addSmallCart,
  GLUE: addGlue,
};

/** An item on its own, that somebody may hold up. */
export function buildItem(kind: ItemKind): Thing {
  const item = new Thing();
  addItem[kind](item);
  return item;
}

/** The cart in its real size. Drives towards +x. */
export function buildHandCart(): Thing {
  const cart = new Thing();
  addHandCart(cart);
  return cart;
}

/** Whoever stands in there does not get away. Lies flat on a pad. */
export function buildPuddle(): Thing {
  const puddle = new Thing();
  const corners = Array.from({ length: 22 }, (_, index): FlatPoint => {
    const angle = (index / 22) * Math.PI * 2;
    const radius = 0.5 + 0.13 * Math.sin(index * 2.3) + 0.06 * (index % 2);
    return [Math.cos(angle) * radius, Math.sin(angle) * radius];
  });
  const glue = addPart(puddle, createSlab(corners, 0.03), cel("#dfeab0"));
  layDown(glue).castShadow = false;
  return puddle;
}
