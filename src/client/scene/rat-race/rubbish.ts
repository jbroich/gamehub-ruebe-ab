import type { Object3D } from "three";
import {
  ratRace,
  type Rubbish,
  type RubbishKind,
  type Spot,
  type Yard,
} from "../../../shared/minigames/rat-race.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  addThing,
  layDown,
  type Thing,
} from "../ink/parts.ts";
import {
  createBall,
  createBlock,
  createBox,
  createCutout,
  createCylinder,
  createDisc,
  createPanel,
  createRing,
  createSlab,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom, type Random } from "../shapes/random.ts";

/** Everything the rules know about, exactly as large as they say. */
export function buildRubbish(yard: Object3D, plan: Yard): void {
  for (const thing of plan.rubbish) {
    const random = createRandom(thing.id * 97 + 11);
    const place = addThing(yard, [thing.x, 0, thing.z]);
    builders[thing.kind](place, thing, random);
  }
  for (const spot of plan.spots) {
    if (spot.kind === "GREASE") addGrease(yard, spot);
    else addFood(yard, spot);
  }
}

const builders: Record<
  RubbishKind,
  (place: Thing, size: Rubbish, random: Random) => void
> = { BIN: buildBin, BAG: buildBags, FENCE: buildFence };

const binColors = [
  ["#2f7f55", "#235f41"],
  ["#2f7f92", "#1f5a6c"],
  ["#8c3a28", "#6a2a1e"],
] as const;

/** A container on wheels, higher than any rat jumps. */
function buildBin(bin: Thing, size: Rubbish, random: Random): void {
  const [color, dark] = random.pick(binColors);
  const { height } = size;
  const [width, depth] = [2 * size.halfWidth, 2 * size.halfDepth];
  const side: FlatPoint[] = [
    [-width * 0.42, 0.18],
    [width * 0.42, 0.18],
    [width / 2, height - 0.16],
    [-width / 2, height - 0.16],
  ];
  const tub = createSlab(side, depth - 0.08);
  addPart(bin, tub, cel(color), [0, 0, -depth / 2 + 0.04]);
  for (const z of [-0.28, 0, 0.28]) {
    for (const end of [-1, 1]) {
      const rib = createBox(0.05, height * 0.62, 0.1, 0.02);
      const x = end * width * 0.475;
      addPart(bin, rib, cel(dark), [x, height * 0.52, z * depth]).rotation.z =
        -end * 0.07;
    }
  }
  const front = createBox(width * 0.78, 0.1, 0.06, 0.02);
  addPart(bin, front, cel(dark), [0, height * 0.6, depth / 2]);
  const rim = createBox(width + 0.08, 0.12, depth + 0.04, 0.03);
  addPart(bin, rim, cel(dark), [0, height - 0.17, 0]);
  // Never quite closed, because it never is empty.
  const lid = createBox(width + 0.04, 0.08, depth, 0.03);
  const cover = addPart(bin, lid, cel(color), [0.02, height - 0.02, -0.02]);
  cover.rotation.x = random.between(-0.02, 0.14);
  for (let bag = 0; bag < 3; bag++) {
    const ball = createBall(0.19, 10, 8);
    addPart(bin, ball, cel(bag % 2 ? "#3a3340" : "#4b4456"), [
      (bag - 1) * 0.3,
      height - 0.08,
      depth / 2 - 0.1,
    ]);
  }
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      const wheel = createCylinder(0.1, 0.1, 0.09, 14);
      addPart(bin, wheel, cel(palette.rubber), [
        x * width * 0.34,
        0.1,
        z * depth * 0.4,
      ]).rotation.x = Math.PI / 2;
    }
  }
  const label = createPanel(0.34, 0.26);
  addDecal(bin, label, flat(palette.bone), [
    0.05,
    height * 0.42,
    depth / 2 - 0.03,
  ]);
  const skull = createDisc(0.075, 8);
  addDecal(bin, skull, flat(palette.ink), [
    0.05,
    height * 0.43,
    depth / 2 - 0.02,
  ]);
}

/** Full, soft and leaking. Low enough to jump over. */
function buildBags(bags: Thing, size: Rubbish, random: Random): void {
  const { halfWidth, halfDepth, height } = size;
  const colors = ["#3b3446", "#4a4258", "#2f2a3a", "#41506a"];
  for (const [index, z] of [-0.62, 0.02, 0.6].entries()) {
    const radius = random.between(0.33, 0.38);
    const color = cel(colors[(index + size.id) % colors.length] ?? "");
    const x = random.between(-0.06, 0.06);
    const sack = addPart(bags, createBall(radius, 14, 10), color, [
      x,
      height * 0.44,
      z * halfDepth,
    ]);
    sack.scale.set(halfWidth / radius, (height * 0.92) / (2 * radius), 1.02);
    const knot = createCylinder(0.09, 0.035, 0.13, 8);
    addPart(bags, knot, color, [x, height * 0.98, z * halfDepth]).rotation.z =
      random.between(-0.4, 0.4);
    const tie = createRing(0.045, 0.016, 5, 10);
    layDown(
      addPart(bags, tie, cel(palette.acid), [x, height * 0.92, z * halfDepth]),
    );
    const shine = addDecal(bags, createPanel(0.05, 0.2), flat("#8f88a8"), [
      x - 0.12,
      height * 0.62,
      z * halfDepth + radius * 0.9,
    ]);
    shine.rotation.set(-0.5, 0, 0.5);
  }
  // Some of it already got out.
  const peel = createCutout([
    [-0.16, 0],
    [0, -0.07],
    [0.17, 0.02],
    [0.02, 0.09],
  ]);
  layDown(
    addPart(bags, peel, cel(palette.acid), [-halfWidth - 0.12, 0.015, 0.25]),
  );
  addPart(bags, createCylinder(0.08, 0.08, 0.2, 12), cel(palette.steel), [
    -halfWidth - 0.05,
    0.08,
    -0.35,
  ]).rotation.set(Math.PI / 2, 0, 0.7);
}

/** Old pallets that somebody put across the yard, on purpose. */
function buildFence(fence: Thing, size: Rubbish): void {
  const { halfWidth, halfDepth, height } = size;
  const boardCount = 26;
  const distance = (2 * halfDepth) / boardCount;
  for (let board = 0; board < boardCount; board++) {
    const z = -halfDepth + (board + 0.5) * distance;
    const cut = ((board * 7) % 5) * 0.022;
    const plank = createBlock(0.05, height - cut, distance * 0.74);
    const color = board % 4 === 0 ? palette.darkPlank : palette.plank;
    const side = board % 9 < 5 ? -1 : 1;
    const part = addPart(fence, plank, cel(color), [
      side * (halfWidth - 0.03),
      (height - cut) / 2,
      z,
    ]);
    part.rotation.x = ((board % 3) - 1) * 0.02;
  }
  for (const y of [height * 0.3, height * 0.78]) {
    const rail = createBlock(0.12, 0.09, 2 * halfDepth);
    addPart(fence, rail, cel(palette.oldWood), [0, y, 0]);
  }
  // Yellow on top, so that everybody sees it in time.
  for (let mark = 0; mark < 10; mark++) {
    const z = -halfDepth + (mark + 0.5) * ((2 * halfDepth) / 10);
    const color = mark % 2 ? palette.ink : palette.acid;
    const strip = createBlock(0.17, 0.06, (2 * halfDepth) / 10);
    addPart(fence, strip, cel(color), [0, height - 0.02, z]);
  }
}

/** Nobody knows where it comes from. It is only known to be slippery. */
function addGrease(yard: Object3D, { x, z, id }: Spot): void {
  const random = createRandom(id * 131 + 7);
  const { radius } = ratRace.grease;
  const outlineOf = (size: number): FlatPoint[] =>
    Array.from({ length: 22 }, (_, corner) => {
      const angle = (corner / 22) * 2 * Math.PI;
      const reach = size * random.between(0.86, 1.1);
      return [Math.cos(angle) * reach, Math.sin(angle) * reach];
    });
  const spill = addThing(yard, [x, 0, z]);
  const add = (points: FlatPoint[], color: string, height: number) =>
    layDown(addDecal(spill, createCutout(points), flat(color), [0, height, 0]));
  add(outlineOf(radius * 1.06), palette.ink, 0.008);
  add(outlineOf(radius * 0.97), "#6f5a12", 0.012);
  add(outlineOf(radius * 0.72), "#a88a1c", 0.016);
  for (const [left, front, width] of [
    [-0.4, -0.35, 0.7],
    [0.15, 0.1, 0.5],
    [-0.15, 0.45, 0.35],
  ] as const) {
    const shine = createPanel(width, 0.07);
    layDown(addDecal(spill, shine, flat("#f0dc7a"), [left, 0.02, front]));
  }
}

/** What stinks the most tastes the best. */
function addFood(yard: Object3D, { x, z, id }: Spot): void {
  const plate = addThing(yard, [x, 0, z], id * 1.7);
  const wet = createDisc(0.72, 18);
  layDown(
    addDecal(plate, wet, flat("#5a6b2a", { opacity: 0.55 }), [0, 0.01, 0]),
  );
  if (id % 2 === 0) buildCheese(plate);
  else buildFish(plate);
}

function buildCheese(plate: Thing): void {
  const wedge: FlatPoint[] = [
    [-0.42, -0.24],
    [0.46, 0],
    [-0.42, 0.28],
  ];
  const yellow = cel("#f0c33c");
  const cheese = addPart(plate, createSlab(wedge, 0.3), yellow, [0, 0.02, 0]);
  cheese.rotation.x = -Math.PI / 2;
  for (const [x, y, z, size] of [
    [-0.2, 0.32, 0, 0.09],
    [0.08, 0.32, -0.03, 0.06],
    [-0.05, 0.32, 0.12, 0.05],
  ] as const) {
    const hole = createDisc(size, 12);
    layDown(addDecal(plate, hole, flat("#a8781c"), [x, y + 0.005, z]));
  }
  const rind = createBox(0.06, 0.32, 0.56, 0.02);
  addPart(plate, rind, cel(palette.rust), [-0.43, 0.17, -0.02]);
}

function buildFish(plate: Thing): void {
  const bone = cel(palette.bone);
  addPart(plate, createBlock(0.86, 0.06, 0.06), bone, [0, 0.09, 0]);
  for (let rib = 0; rib < 5; rib++) {
    const length = 0.4 - rib * 0.055;
    const part = createBlock(0.05, 0.05, length);
    addPart(plate, part, bone, [-0.16 + rib * 0.13, 0.09, 0]);
  }
  const head: FlatPoint[] = [
    [-0.32, 0],
    [0, 0.21],
    [0.08, 0],
    [0, -0.21],
  ];
  const skull = addPart(
    plate,
    createSlab(head, 0.18),
    cel("#7fa0a0"),
    [-0.36, 0.02, 0],
  );
  skull.rotation.x = -Math.PI / 2;
  layDown(
    addDecal(
      plate,
      createDisc(0.055, 10),
      flat(palette.ink),
      [-0.44, 0.215, 0],
    ),
  );
  const tail: FlatPoint[] = [
    [0, 0.03],
    [0.24, 0.22],
    [0.17, 0],
    [0.24, -0.22],
    [0, -0.03],
  ];
  addPart(
    plate,
    createSlab(tail, 0.05),
    cel("#7fa0a0"),
    [0.42, 0.06, 0],
  ).rotation.x = -Math.PI / 2;
}
