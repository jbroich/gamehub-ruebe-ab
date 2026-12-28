import { type Object3D, Vector3 } from "three";
import { cel, type Drawing, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addGroup,
  addPart,
  addRod,
  addThing,
  layDown,
} from "../ink/parts.ts";
import {
  createBlock,
  createBox,
  createCapsule,
  createCylinder,
  createDisc,
  createPanel,
  createRing,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { buildBurner } from "./iron.ts";

const wallZ = -10.5;
export const stoveY = -1.3;

/** Tiles that were white when the market opened. */
const tiles: Drawing = {
  width: 1200,
  height: 500,
  draw(context) {
    const { between, pick } = createRandom(14);
    context.fillStyle = "#3f7378";
    context.fillRect(0, 0, this.width, this.height);
    const [columns, rows] = [48, 20];
    const [wide, high] = [this.width / columns, this.height / rows];
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const isOdd = between(0, 1) < 0.16;
        context.fillStyle = isOdd
          ? pick(["#6fa39c", "#8fb8a8", "#4f8a8a"])
          : "#5b9696";
        context.fillRect(column * wide + 1, row * high + 1, wide - 2, high - 2);
      }
    }
    // Nobody has ever wiped up there.
    context.fillStyle = "#c9862a";
    for (let drop = 0; drop < 16; drop++) {
      const x = between(100, 1100);
      const y = between(120, 340);
      const long = between(16, 90);
      context.fillRect(x, y, 6, long);
      context.beginPath();
      context.arc(x + 3, y + long, 6, 0, 7);
      context.fill();
    }
  },
};

/** The kitchen behind the food alley. The health inspector never came back. */
export function buildKitchen(plan: Object3D, radius: number): void {
  const wall = createPanel(48, 20);
  addPart(plan, wall, cel("#ffffff", { drawing: tiles }), [0, 6, wallZ]);
  const stove = addThing(plan);
  const top = createBox(40, 0.5, 26, 0.06);
  addPart(stove, top, cel(palette.steel), [0, stoveY - 0.25, 1.5]);
  const back = createBox(40, 1.1, 0.5, 0.05);
  addPart(stove, back, cel(palette.slate), [0, stoveY + 0.5, wallZ + 1.4]);
  buildBurner(plan, radius);
  // Whatever missed the pan stays where it fell.
  const { between, pick } = createRandom(6);
  for (let stain = 0; stain < 18; stain++) {
    const side = stain % 2 ? 1 : -1;
    const place = [
      side * (radius + between(1.4, 6)),
      stoveY + 0.012,
      between(-6, 6),
    ] as const;
    const color = pick(["#c9862a", "#6f8086", "#a86f36"]);
    const paint = flat(color, { isPulledForward: true });
    const size = between(0.12, 0.5);
    layDown(addDecal(plan, createDisc(size, 12), paint, place));
  }
  buildHood(plan);
  buildRail(plan);
  buildNeighbors(plan, radius);
}

/** Takes in all the smoke, and gives half of it back. */
function buildHood(plan: Object3D): void {
  const hood = addThing(plan, [0, 7.1, wallZ + 2]);
  const steel = cel(palette.steel);
  addPart(hood, createBox(19, 1.1, 3.6, 0.08), steel);
  addPart(hood, createBox(19.4, 0.3, 4, 0.05), cel(palette.acid), [0, -0.6, 0]);
  addPart(hood, createBox(4, 5, 2.4, 0.08), cel(palette.slate), [0, 3, -0.4]);
  for (let light = -2; light <= 2; light++) {
    const lamp = createBox(1.6, 0.1, 0.4, 0.03);
    addDecal(hood, lamp, flat(palette.lampCore), [light * 3.6, -0.78, 1.2]);
  }
}

/** Ladles, sieves and a cleaver, in no order at all. */
function buildRail(plan: Object3D): void {
  const rail = addGroup(plan, [0, 3.7, wallZ + 0.35]);
  const bar = addThing(rail);
  const [from, to] = [new Vector3(-12, 0, 0), new Vector3(12, 0, 0)];
  addRod(bar, from, to, 0.07, cel(palette.iron));
  const { between, pick } = createRandom(41);
  for (let tool = 0; tool < 15; tool++) {
    const thing = addThing(rail, [
      (tool - 7) * 1.45 + between(-0.2, 0.2),
      0,
      0.12,
    ]);
    const kind = pick(["LADLE", "PAN", "SIEVE", "CLEAVER"]);
    const long = between(1, 1.6);
    const shaft = createBlock(0.1, long, 0.08);
    addPart(thing, shaft, cel(palette.iron), [0, -long / 2, 0]);
    if (kind === "LADLE") {
      const cup = createCylinder(0.36, 0.26, 0.3, 18);
      addPart(thing, cup, cel(palette.steel), [0, -long - 0.1, 0.1]);
    } else if (kind === "PAN") {
      const size = between(0.5, 0.72);
      const dish = createCylinder(size, size, 0.14, 24);
      const part = addPart(thing, dish, cel("#37323f"), [0, -long - size, 0]);
      part.rotation.x = Math.PI / 2;
      const shine = createRing(size * 0.7, 0.03, 4, 24);
      addDecal(thing, shine, flat("#5a5468"), [0, -long - size, 0.09]);
    } else if (kind === "SIEVE") {
      const ring = createRing(0.42, 0.06, 6, 20);
      addPart(thing, ring, cel(palette.bone), [0, -long - 0.42, 0]);
      const net = createDisc(0.4, 18);
      addDecal(thing, net, flat("#8a8a78"), [0, -long - 0.42, 0]);
    } else {
      const blade = createBox(0.66, 0.95, 0.06, 0.02);
      addPart(thing, blade, cel(palette.steel), [0.2, -long - 0.4, 0]);
    }
  }
}

/** What else stands on the stove. */
function buildNeighbors(plan: Object3D, radius: number): void {
  const pot = addThing(plan, [-radius - 4.4, stoveY, -4.6]);
  const red = cel(palette.rust);
  addPart(pot, createCylinder(1.7, 1.6, 2.5, 34), red, [0, 1.25, 0]);
  addPart(
    pot,
    createCylinder(1.8, 1.8, 0.2, 34),
    cel(palette.bone),
    [0, 2.5, 0],
  );
  addPart(
    pot,
    createCylinder(0.25, 0.25, 0.3, 14),
    cel(palette.iron),
    [0, 2.75, 0],
  );
  for (const side of [-1, 1]) {
    const ear = createRing(0.4, 0.12, 8, 18);
    addPart(pot, ear, cel(palette.iron), [side * 1.85, 1.9, 0]);
  }
  const oil = addThing(plan, [-radius - 2.7, stoveY, -0.6]);
  const glass = cel(palette.acid);
  addPart(oil, createCylinder(0.55, 0.55, 1.7, 22), glass, [0, 0.85, 0]);
  addPart(oil, createCylinder(0.18, 0.5, 0.6, 18), glass, [0, 2, 0]);
  addPart(
    oil,
    createCylinder(0.2, 0.2, 0.25, 14),
    cel(palette.red),
    [0, 2.4, 0],
  );
  addPart(
    oil,
    createCylinder(0.57, 0.57, 0.7, 22),
    cel(palette.bone),
    [0, 0.8, 0],
  );
  const butter = addThing(plan, [radius + 2.9, stoveY, 0.6], 0.3);
  const plate = createCylinder(1.35, 1, 0.16, 30);
  addPart(butter, plate, cel(palette.bone), [0, 0.1, 0]);
  const block = createBox(1.5, 0.6, 0.8, 0.08);
  addPart(butter, block, cel("#f4d873"), [0, 0.46, 0]);
  const slice = createBox(0.2, 0.6, 0.8, 0.05);
  addPart(butter, slice, cel("#f4d873"), [0.96, 0.4, 0]).rotation.z = -0.5;
  const knife = createCapsule(0.07, 1.8, 8);
  const part = addPart(butter, knife, cel(palette.steel), [0.1, 0.84, 0.1]);
  part.rotation.set(0, 0.4, Math.PI / 2);
}
