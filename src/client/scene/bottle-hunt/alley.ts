import { type Object3D, Vector3 } from "three";
import { findYard } from "../../../shared/minigames/bottle-hunt.ts";
import { addCrate, addNeon, type NeonTube } from "../district/props.ts";
import { cel, type Drawing, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addGroup,
  addPart,
  addThing,
  layDown,
  type Position,
} from "../ink/parts.ts";
import { createTone, giveTone } from "../minigame/emphasis.ts";
import {
  createBall,
  createBlock,
  createBox,
  createCapsule,
  createCylinder,
  createDisc,
  createPanel,
  createSlab,
  createTube,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";

/** Wet stones, and whatever light finds its way down here. */
const stones: Drawing = {
  width: 1200,
  height: 760,
  draw(context) {
    const { between, pick } = createRandom(61);
    context.fillStyle = "#a49cab";
    context.fillRect(0, 0, this.width, this.height);
    const [rows, columns] = [19, 24];
    const [wide, high] = [this.width / columns, this.height / rows];
    for (let row = 0; row < rows; row++) {
      for (let column = -1; column < columns; column++) {
        if (between(0, 1) > 0.42) continue;
        context.fillStyle = pick(["#ada5b3", "#9a92a2", "#b3abb8", "#968e9f"]);
        const left = (column + (row % 2) / 2) * wide;
        context.fillRect(left + 2, row * high + 2, wide - 4, high - 4);
      }
    }
  },
};

/** The walls and everything that stands and hangs at them */
const alleyTone = createTone("surroundings", "#54465f");

/** Behind the stalls, where the glasses are washed and the night gets loud. */
export function buildAlley(plan: Object3D, figureCount: number): void {
  const { halfWidth, halfDepth } = findYard(figureCount);
  const wallZ = -halfDepth - 0.1;
  const ground = createPanel(38, 24);
  const wet = cel("#ffffff", { drawing: stones });
  giveTone(plan, alleyTone);
  giveTone(layDown(addPart(plan, ground, wet, [0, 0, 2])), "NONE");
  // Hardly to be seen, because everything else on the ground is worth money.
  for (const [across, ahead, size] of [
    [-0.24, 0.55, 0.9],
    [0.5, 0.7, 0.7],
    [-0.62, 0.42, 0.6],
    [0.24, 0.05, 0.6],
    [0.1, -0.5, 0.7],
  ] as const) {
    const puddle = flat("#9f9fae", { isPulledForward: true });
    const place: Position = [across * halfWidth, 0.006, ahead * halfDepth];
    const part = layDown(addDecal(plan, createDisc(size, 22), puddle, place));
    giveTone(part, "NONE");
    part.scale.set(1.3, 0.62, 1);
  }
  buildWall(plan, wallZ);
  // With a machine in the middle, there are two stalls next to it.
  const stalls = figureCount < 5 ? [0] : [-0.5 * halfWidth, 0.5 * halfWidth];
  for (const x of stalls) buildStall(plan, [x, 0, wallZ + 0.1]);
  buildSides(plan, halfWidth, halfDepth);
  buildLanterns(plan, halfWidth);
  buildGutter(plan, halfWidth, halfDepth + 0.25);
}

/** Where the yard ends at the front. Nobody has ever cleaned it. */
function buildGutter(plan: Object3D, halfWidth: number, z: number): void {
  const paint = flat(palette.ink, { isPulledForward: true });
  const length = 2 * halfWidth;
  layDown(addDecal(plan, createPanel(length, 0.34), paint, [0, 0.006, z]));
  const bar = flat("#7d7890", { isPulledForward: true });
  const count = Math.round(length / 0.42);
  for (let index = 0; index < count; index++) {
    const x = ((index + 0.5) / count - 0.5) * length;
    layDown(addDecal(plan, createPanel(0.2, 0.24), bar, [x, 0.01, z]));
  }
}

function buildWall(plan: Object3D, wallZ: number): void {
  const wall = addThing(plan, [0, 0, wallZ - 0.3]);
  const slab = createBlock(40, 9, 0.6);
  addPart(wall, slab, cel("#8a4634"), [0, 4.5, 0]);
  const { between, pick } = createRandom(18);
  for (let brick = 0; brick < 90; brick++) {
    const stone = createPanel(between(0.35, 0.55), 0.17);
    const color = pick(["#7a3b2c", "#9a5340", "#6e3428"]);
    const y = Math.round(between(1, 46)) * 0.19;
    addDecal(wall, stone, cel(color), [between(-13, 13), y, 0.31]);
  }
  const base = createBlock(40, 0.4, 0.8);
  addPart(wall, base, cel("#5d5468"), [0, 0.2, 0]);
  // Whoever lives up there does not carry the empties down.
  for (const x of [-8.8, 0, 8.8]) buildBalcony(plan, x, wallZ);
}

function buildBalcony(plan: Object3D, x: number, wallZ: number): void {
  const balcony = addThing(plan, [x, 3.7, wallZ + 0.35]);
  const slab = createBox(3.4, 0.2, 1, 0.03);
  addPart(balcony, slab, cel(palette.concrete), [0, 0, 0]);
  for (let bar = 0; bar < 12; bar++) {
    const rod = createBlock(0.06, 0.9, 0.06);
    addPart(balcony, rod, cel(palette.iron), [bar * 0.29 - 1.6, 0.5, 0.42]);
  }
  const rail = createBlock(3.4, 0.1, 0.1);
  addPart(balcony, rail, cel(palette.iron), [0, 0.95, 0.42]);
  const door = createPanel(1.2, 2);
  addDecal(plan, door, flat(palette.windowLight), [x, 4.8, wallZ + 0.02]);
}

const fish: readonly NeonTube[] = [
  {
    color: palette.neonOrange,
    isClosed: true,
    points: [
      [-0.62, 0.05],
      [-0.5, -0.36],
      [0.5, -0.36],
      [0.62, 0.05],
    ],
  },
  ...[-0.3, 0, 0.3].map((x) => ({
    color: palette.neonYellow,
    points: [
      [x, 0.18],
      [x + 0.08, 0.3],
      [x - 0.06, 0.42],
      [x + 0.02, 0.56],
    ] as const,
  })),
];

/** Soup, all night long. */
function buildStall(plan: Object3D, place: Position): void {
  const stall = addGroup(plan, place);
  const counter = addThing(stall);
  const box = createBox(3.5, 1.05, 0.7, 0.05);
  addPart(counter, box, cel(palette.darkTeal), [0, 0.52, 0.25]);
  for (let board = 0; board < 6; board++) {
    const slat = createBlock(0.08, 0.86, 0.04);
    addPart(counter, slat, cel(palette.teal), [board * 0.6 - 1.5, 0.52, 0.62]);
  }
  const top = createBox(3.8, 0.13, 0.95, 0.03);
  addPart(counter, top, cel(palette.plank), [0, 1.1, 0.28]);
  const steel = cel(palette.steel);
  for (const [x, radius] of [
    [-1.1, 0.34],
    [-0.25, 0.28],
  ] as const) {
    const pot = addThing(stall, [x, 1.17, 0.25]);
    addPart(
      pot,
      createCylinder(radius, radius * 0.94, 0.44, 20),
      steel,
      [0, 0.22, 0],
    );
    const soup = createCylinder(radius * 0.86, radius * 0.86, 0.03, 20);
    addPart(pot, soup, cel(palette.orange), [0, 0.44, 0]);
  }
  for (let bowl = 0; bowl < 5; bowl++) {
    const dish = createCylinder(0.19, 0.1, 0.1, 14);
    addPart(counter, dish, cel(palette.bone), [
      0.9 + (bowl % 2) * 0.46,
      1.22 + Math.floor(bowl / 2) * 0.1,
      0.25,
    ]);
  }
  // The awning, in stripes, and with a sign that everybody understands.
  for (let stripe = 0; stripe < 8; stripe++) {
    const cloth = createBlock(0.48, 0.05, 1.3);
    const color = stripe % 2 ? palette.bone : palette.red;
    const part = addPart(counter, cloth, cel(color), [
      stripe * 0.48 - 1.68,
      2.55,
      0.45,
    ]);
    part.rotation.x = 0.32;
    const edge = createCylinder(0.24, 0.24, 0.05, 14);
    const flap = addPart(counter, edge, cel(color), [
      stripe * 0.48 - 1.68,
      2.33,
      1.07,
    ]);
    flap.rotation.x = Math.PI / 2;
  }
  const sign = addThing(stall, [0, 3.05, 0.55]);
  addPart(sign, createBox(1.9, 1.2, 0.14, 0.05), cel(palette.signboard));
  const shape = { radius: 0.035, segments: 40, sides: 6, tension: 0.3 };
  addNeon(sign, fish, [0, -0.08, 0.12], shape);
}

function buildSides(
  plan: Object3D,
  halfWidth: number,
  halfDepth: number,
): void {
  for (const side of [-1, 1]) {
    const x = side * (halfWidth + 0.6);
    // A row of crates and bins says where the yard ends.
    const row = addGroup(plan, [x, 0, 0]);
    addCrate(row, [0, 0, 0.7 - halfDepth], 0.95, side * 0.1, palette.palePlank);
    addCrate(row, [side * 0.1, 0.95, 0.7 - halfDepth], 0.75, 0.4);
    buildBin(row, [0, 0, 1], side > 0 ? "#3f7a6a" : "#8a5a2a");
    addCrate(row, [0, 0, 2.2], 0.9, -0.15);
    if (halfDepth > 4.5) {
      buildBin(row, [0.1 * side, 0, 3.4], side > 0 ? "#b8542a" : "#4a6a8a");
    }
    buildSacks(row, [0, 0, halfDepth - 0.7]);
    const wall = addThing(plan, [side * (halfWidth + 1.5), 0, 2 - halfDepth]);
    const slab = createBlock(0.5, 5, 4.2);
    addPart(wall, slab, cel(side > 0 ? "#6a3a50" : "#3a5a62"), [0, 2.5, 0]);
    // Posters nobody has ever taken off again.
    for (const [z, y, color] of [
      [-0.9, 1.9, palette.acid],
      [0.2, 2.2, palette.red],
      [1.3, 1.8, palette.neonBlue],
    ] as const) {
      const poster = createPanel(0.9, 1.2);
      const part = addDecal(wall, poster, cel(color), [-side * 0.27, y, z]);
      part.rotation.y = -side * (Math.PI / 2);
      const stain = addDecal(wall, createDisc(0.26, 9), flat(palette.ink), [
        -side * 0.28,
        y + 0.12,
        z,
      ]);
      stain.rotation.y = -side * (Math.PI / 2);
    }
  }
}

function buildBin(row: Object3D, place: Position, color: string): void {
  const bin = addThing(row, place);
  const body = createCylinder(0.46, 0.38, 1.05, 18);
  addPart(bin, body, cel(color), [0, 0.52, 0]);
  const lid = createCylinder(0.5, 0.5, 0.12, 18);
  const part = addPart(bin, lid, cel(palette.iron), [0, 1.12, 0]);
  part.rotation.z = 0.14;
  for (const y of [0.3, 0.72]) {
    const hoop = createCylinder(0.46, 0.44, 0.06, 18);
    addPart(bin, hoop, cel(palette.iron), [0, y, 0]);
  }
}

function buildSacks(row: Object3D, [x, y, z]: Position): void {
  const sacks = addThing(row, [x, y, z]);
  for (const [dx, dz, size, color] of [
    [-0.2, 0, 0.46, "#2f2a3a"],
    [0.3, 0.2, 0.4, "#3a3448"],
    [0.05, 0.45, 0.34, "#2f2a3a"],
  ] as const) {
    const sack = createBall(size, 14, 10);
    addPart(sacks, sack, cel(color), [dx, size * 0.8, dz]).scale.y = 0.9;
    const knot = createCapsule(0.05, 0.1, 8);
    addPart(sacks, knot, cel(palette.bone), [dx, size * 1.7, dz]);
  }
}

/** Across the alley, and none of them hangs straight. */
function buildLanterns(plan: Object3D, halfWidth: number): void {
  const z = -2.4;
  const string = addThing(plan);
  const points = Array.from({ length: 9 }, (_, point) => {
    const share = point / 8;
    const x = (share * 2 - 1) * (halfWidth + 1.4);
    const dip = 0.8 * Math.sin(share * Math.PI * 3) ** 2;
    return new Vector3(x, 5.5 - dip, z);
  });
  const shape = { radius: 0.025, segments: 60, sides: 5 };
  const rope = addPart(string, createTube(points, shape), cel(palette.ink));
  rope.castShadow = false;
  points.slice(1, -1).forEach(({ x, y }, index) => {
    const lantern = addThing(plan, [x, y - 0.42, z]);
    const color = [palette.red, palette.acid, palette.orange][index % 3] ?? "";
    const paper = addPart(lantern, createBall(0.28, 14, 10), flat(color));
    paper.scale.y = 1.15;
    paper.castShadow = false;
    for (const side of [-1, 1]) {
      const ring = createCylinder(0.13, 0.13, 0.07, 12);
      const place = [0, side * 0.31, 0] as const;
      addPart(lantern, ring, cel(palette.ink), place).castShadow = false;
    }
  });
  const arch: FlatPoint[] = [
    [-0.12, 0],
    [0.12, 0],
    [0.12, 5.7],
    [-0.12, 5.7],
  ];
  for (const side of [-1, 1]) {
    const post = createSlab(arch, 0.24);
    const place: Position = [side * (halfWidth + 1.3), 0, z];
    addPart(addThing(plan), post, cel(palette.iron), place);
  }
}
