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
  createBall,
  createBox,
  createCutout,
  createCylinder,
  createDisc,
  createPanel,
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

/** A glove that has seen a lot of pockets, with fingers as long as its name. */
function addLongFingers(item: Object3D): void {
  const glove = cel(palette.bone);
  const cuff = createCylinder(0.17, 0.2, 0.2, 18);
  addPart(item, cuff, cel(palette.red), [0, 0.1, 0]);
  addPart(item, createBox(0.36, 0.3, 0.15, 0.06), glove, [0, 0.34, 0]);
  for (const [x, length, lean] of [
    [-0.14, 0.4, 0.14],
    [-0.045, 0.52, 0.04],
    [0.05, 0.48, -0.05],
    [0.14, 0.34, -0.16],
  ] as const) {
    const knuckle = new Vector3(x, 0.46, 0);
    const middle = new Vector3(x - lean * 0.5, 0.46 + length * 0.6, 0.02);
    const tip = new Vector3(x - lean, 0.46 + length, 0.12);
    addPart(
      item,
      createTube([knuckle, middle, tip], {
        radius: 0.045,
        segments: 12,
        sides: 8,
      }),
      glove,
    );
  }
  const thumb = [
    new Vector3(0.16, 0.28, 0),
    new Vector3(0.32, 0.36, 0.04),
    new Vector3(0.36, 0.54, 0.08),
  ];
  addPart(
    item,
    createTube(thumb, { radius: 0.05, segments: 12, sides: 8 }),
    glove,
  );
}

/** Pink, used, and with enough foam to be found. */
function addSoap(soap: Object3D): void {
  const foam = cel("#f3efe2");
  addPart(soap, createBox(0.56, 0.2, 0.36, 0.08), cel("#e58fb0"), [0, 0.12, 0]);
  addDecal(soap, createPanel(0.3, 0.05), flat("#a8486c"), [0, 0.13, 0.182]);
  for (const [x, y, z, size] of [
    [-0.24, 0.07, 0.2, 0.09],
    [-0.1, 0.05, 0.25, 0.065],
    [0.26, 0.06, 0.17, 0.08],
    [0.2, 0.25, 0.05, 0.07],
    [0.1, 0.27, -0.04, 0.05],
  ] as const) {
    addPart(soap, createBall(size, 12, 9), foam, [x, y, z]);
  }
}

/** The usual die, but yellow with a weight at the bottom that nobody hides. */
function addLoadedDie(item: Object3D): void {
  const die = addGroup(item, [0, 0.42, 0]);
  die.scale.setScalar(0.5);
  die.rotation.set(0.12, 0.45, 0.2);
  die.add(...buildDie(true).children);
  const lead = createCylinder(0.24, 0.3, 0.14, 18);
  addPart(item, lead, cel(palette.slate), [0, 0.07, 0]);
}

function addBettingSlip(item: Object3D): void {
  const slip = addGroup(item, [0, 0.42, 0]);
  slip.rotation.z = -0.1;
  const paper = createBox(0.5, 0.74, 0.03, 0.01);
  addPart(slip, paper, cel(palette.bone));
  // In the light, or nobody could read it.
  addDecal(slip, createPanel(0.47, 0.71), flat("#efe4c8"), [0, 0, 0.0165]);
  const ink = flat(palette.ink);
  for (const [y, width] of [
    [0.26, 0.36],
    [0.16, 0.28],
    [0.06, 0.34],
  ] as const) {
    addDecal(slip, createPanel(width, 0.035), ink, [
      (width - 0.36) / 2,
      y,
      0.019,
    ]);
  }
  const tick: FlatPoint[] = [
    [-0.16, -0.14],
    [-0.1, -0.09],
    [-0.04, -0.17],
    [0.13, 0.0],
    [0.17, -0.05],
    [-0.04, -0.28],
  ];
  addDecal(slip, createCutout(tick), flat(palette.red), [0, 0, 0.021]);
}

/** Small enough for a pocket. How it gets larger is nobody's business. */
function addMovingVan(item: Object3D): void {
  const van = addGroup(item, [0, 0, 0]);
  van.rotation.y = -0.45;
  addPart(
    van,
    createBox(0.62, 0.44, 0.36, 0.03),
    cel(palette.acid),
    [-0.12, 0.4, 0],
  );
  addPart(
    van,
    createBox(0.26, 0.3, 0.34, 0.04),
    cel(palette.red),
    [0.34, 0.32, 0],
  );
  addPart(
    van,
    createBox(0.1, 0.13, 0.3, 0.02),
    cel(palette.bone),
    [0.44, 0.38, 0],
  );
  addDecal(
    van,
    createPanel(0.4, 0.06),
    flat(palette.ink),
    [-0.12, 0.46, 0.182],
  );
  addDecal(
    van,
    createPanel(0.28, 0.05),
    flat(palette.ink),
    [-0.18, 0.35, 0.182],
  );
  for (const x of [-0.26, 0.28]) {
    for (const side of [-0.17, 0.17]) {
      const wheel = createRing(0.075, 0.045, 10);
      addPart(van, wheel, cel(palette.rubber), [x, 0.12, side]);
    }
  }
}

/** Adds an item to something, as a part of it. */
export const addItem: Readonly<Record<ItemKind, (parent: Object3D) => void>> = {
  THIRD_DIE: addThirdDie,
  PADLOCK: addPadlock,
  CROWBAR: addCrowbar,
  HAND_CART: addSmallCart,
  GLUE: addGlue,
  LONG_FINGERS: addLongFingers,
  SOAP: addSoap,
  LOADED_DIE: addLoadedDie,
  BETTING_SLIP: addBettingSlip,
  MOVING_VAN: addMovingVan,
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
