import { type Object3D, Vector3 } from "three";
import { addCrate, addLamp } from "../district/props.ts";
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
import { createTone, giveTone } from "../minigame/emphasis.ts";
import {
  createBlock,
  createBox,
  createCapsule,
  createCylinder,
  createPanel,
  createSlab,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { yardY } from "./measures.ts";

const containerHeight = 2.6;
const houseZ = -9.5;
const floorHeight = 3;

/** The last light behind the city, and a moon that has seen worse. */
const nightSky: Drawing = {
  width: 1500,
  height: 500,
  draw(context) {
    const stripes = [
      ["#16233a", 0],
      ["#23344a", 0.35],
      ["#46384f", 0.55],
      ["#8a3f3a", 0.7],
      ["#cf6424", 0.84],
      ["#ef9a34", 0.93],
    ] as const;
    for (const [color, top] of stripes) {
      context.fillStyle = color;
      context.fillRect(0, top * this.height, this.width, this.height);
    }
    const { between } = createRandom(77);
    context.fillStyle = "#1b2136";
    for (let house = 0; house < 26; house++) {
      const high = between(30, 130);
      const left = house * 60 + between(-12, 12);
      context.fillRect(left, this.height - high, between(34, 74), high);
    }
    context.fillStyle = "#f7c62c";
    for (let light = 0; light < 60; light++) {
      const [x, y] = [between(0, 1500), this.height - between(8, 70)];
      context.fillRect(x, y, 5, 7);
    }
  },
};

const cityTone = createTone("surroundings", "#3f4766");
/** Nobody is ever down there, only the roof matters. */
const wallTone = createTone("surroundings", "#7d4a48");

/** What is left of a house, and what it stood on. */
export function buildSite(
  plan: Object3D,
  { halfWidth, halfDepth }: { halfWidth: number; halfDepth: number },
): void {
  buildSurroundings(giveTone(addGroup(plan), cityTone), halfWidth);
  buildContainers(plan, halfWidth, halfDepth);
  buildBarrier(plan, halfWidth, halfDepth);
}

/** Everything that is far below or far away */
function buildSurroundings(plan: Object3D, halfWidth: number): void {
  const sky = createPanel(130, 44);
  addPart(
    plan,
    sky,
    flat("#ffffff", { drawing: nightSky }),
    [0, 13, -52],
  ).castShadow = false;
  const yard = createPanel(70, 50);
  layDown(addPart(plan, yard, cel("#5a4a44"), [0, yardY, -8]));
  buildHouse(plan);
  buildRubble(plan);
  buildCrane(plan);
  const lamps = addGroup(plan, [0, yardY + 1.4, 0]);
  addLamp(lamps, -halfWidth - 4.2, -5.4);
  addLamp(lamps, halfWidth + 4.4, -5.4);
  const crates = addGroup(plan, [halfWidth + 2.6, yardY, -2.2]);
  addCrate(crates, [0, 0, 0], 1.5, 0.3);
  addCrate(crates, [1.7, 0, -0.5], 1.3, -0.2, palette.palePlank);
  addCrate(crates, [0.4, 1.5, -0.1], 1.1, 0.7);
}

const rooms = [
  { wall: "#c9824a", stripe: "#b56c36" },
  { wall: "#3f8a86", stripe: "#357672" },
  { wall: "#d9b04a", stripe: "#c79a34" },
  { wall: "#9a5a7a", stripe: "#86496a" },
  { wall: "#7a9a4a", stripe: "#688838" },
  { wall: "#c85a48", stripe: "#b04838" },
] as const;

/** Cut open, so that everybody sees what kind of wallpaper people had. */
function buildHouse(plan: Object3D): void {
  const house = addGroup(plan, [-0.5, yardY, houseZ]);
  const roomWidth = 4.6;
  for (let floor = 0; floor < 3; floor++) {
    for (let column = 0; column < 4; column++) {
      // The ball has been here before.
      const isGone =
        (floor === 2 && column !== 1) || (floor === 1 && column === 3);
      if (isGone) continue;
      const x = (column - 1.5) * roomWidth;
      const y = floor * floorHeight;
      const room = addThing(house, [x, y, 0]);
      const look = rooms[(floor * 4 + column * 5) % rooms.length] ?? rooms[0];
      const wall = createBlock(roomWidth, floorHeight, 0.3);
      addPart(room, wall, cel(look.wall), [0, floorHeight / 2, -2.4]);
      const stripe = cel(look.stripe);
      for (let line = 0; line < 9; line++) {
        const strip = createPanel(0.2, floorHeight - 0.3);
        const place = [(line - 4) * 0.5, floorHeight / 2, -2.24] as const;
        addDecal(room, strip, stripe, place);
      }
      const slab = createBox(roomWidth + 0.1, 0.28, 2.9, 0.03);
      addPart(room, slab, cel(palette.concrete), [0, 0, -1]);
      const side = createBlock(0.28, floorHeight, 2.4);
      addPart(room, side, cel("#8a4a34"), [
        -roomWidth / 2,
        floorHeight / 2,
        -1.2,
      ]);
      furnish(room, floor * 4 + column);
    }
  }
  buildBrokenWalls(house, roomWidth);
}

/** Nobody had the time to pack. */
function furnish(room: Object3D, number: number): void {
  const bone = cel(palette.bone);
  if (number % 3 === 0) {
    const tub = createCapsule(0.42, 1, 16);
    const part = addPart(room, tub, bone, [0.6, 0.62, -0.7]);
    part.rotation.z = Math.PI / 2;
    const tap = createCylinder(0.05, 0.05, 0.6, 8);
    addPart(room, tap, cel(palette.steel), [1.35, 1, -0.9]);
    return;
  }
  if (number % 3 === 1) {
    const frame = createBox(1.1, 0.8, 0.08, 0.02);
    const picture = addPart(
      room,
      frame,
      cel(palette.darkPlank),
      [0.5, 1.75, -2.15],
    );
    picture.rotation.z = 0.2;
    const canvas = addDecal(
      room,
      createPanel(0.86, 0.56),
      flat("#7de8ff"),
      [0.5, 1.75, -2.09],
    );
    canvas.rotation.z = 0.2;
    const table = createBox(1.5, 0.1, 0.9, 0.02);
    addPart(room, table, cel(palette.plank), [-0.8, 0.85, -1]);
    for (const x of [-1.4, -0.2]) {
      const leg = createBlock(0.1, 0.8, 0.1);
      addPart(room, leg, cel(palette.darkPlank), [x, 0.45, -1]);
    }
    return;
  }
  const door = createBox(1, 2.1, 0.1, 0.03);
  addPart(room, door, cel(palette.darkTeal), [0.9, 1.2, -2.15]);
  const bed = createBox(1.8, 0.5, 1.1, 0.1);
  addPart(room, bed, cel(palette.red), [-0.9, 0.45, -1]);
  const pillow = createBox(0.5, 0.2, 0.8, 0.08);
  addPart(room, pillow, bone, [-1.5, 0.78, -1]);
}

function buildBrokenWalls(house: Object3D, roomWidth: number): void {
  const brick = cel("#8a4a34");
  const outline: FlatPoint[] = [
    [0, 0],
    [2.6, 0],
    [2.5, 2.2],
    [2.0, 2.6],
    [2.1, 4.3],
    [1.4, 4.9],
    [1.5, 6.4],
    [0.7, 6.9],
    [0.6, 8.7],
    [0, 9.2],
  ];
  const left = addThing(house, [-2 * roomWidth - 2.5, 0, -2.4]);
  const mirrored = outline.map(([x, y]) => [2.6 - x, y] as const);
  addPart(left, createSlab(mirrored, 0.4), brick);
  const right = addThing(house, [2 * roomWidth, 0, -2.4]);
  addPart(right, createSlab(outline, 0.4), brick);
  for (const [wall, x] of [
    [left, 1.6],
    [right, 0.9],
  ] as const) {
    for (const y of [1.3, 4.1]) {
      const window = createPanel(0.9, 1.3);
      addDecal(wall, window, flat("#1c1826"), [x, y, 0.42]);
      const sill = createBlock(1.1, 0.12, 0.2);
      addPart(wall, sill, cel(palette.bone), [x, y - 0.74, 0.46]);
    }
  }
  // Steel that sticks out wherever a floor broke off.
  for (const [x, y] of [
    [roomWidth, 6],
    [0.2, 6],
    [2 * roomWidth, 3],
  ] as const) {
    const bars = addThing(house, [x, y, -1]);
    for (let bar = 0; bar < 4; bar++) {
      const from = new Vector3(-0.2, 0, bar * 0.5 - 0.8);
      const to = new Vector3(0.9, 0.3 - bar * 0.2, bar * 0.5 - 0.8);
      addRod(bars, from, to, 0.05, cel(palette.rust));
    }
  }
}

function buildRubble(plan: Object3D): void {
  const { between, pick } = createRandom(29);
  for (const [x, z, size] of [
    [-6.4, -5.6, 1.4],
    [1.2, -5.8, 1.6],
    [7.4, -6, 1.5],
    [12, -7, 1.7],
    [-12.4, -6.4, 1.5],
  ] as const) {
    const pile = addThing(plan, [x, yardY, z]);
    for (let stone = 0; stone < 13; stone++) {
      const height = between(0.1, 1) * size;
      const reach = (1.5 * size - height) * 1.2;
      const block = createBlock(
        between(0.35, 1),
        between(0.25, 0.6),
        between(0.35, 0.8),
      );
      const color = pick(["#8a4a34", palette.concrete, "#a25a40", "#7a6a60"]);
      const part = addPart(pile, block, cel(color), [
        between(-reach, reach),
        height,
        between(-reach, reach) * 0.6,
      ]);
      part.rotation.set(between(-0.6, 0.6), between(0, 3), between(-0.6, 0.6));
    }
  }
}

/** Only its mast is in the picture. The rest has to be somewhere above. */
function buildCrane(plan: Object3D): void {
  const mast = addThing(plan, [13.4, yardY, -12.5]);
  const yellow = cel(palette.acid);
  const size = 0.85;
  for (const x of [-size, size]) {
    for (const z of [-size, size]) {
      const post = createBlock(0.24, 24, 0.24);
      addPart(mast, post, yellow, [x, 12, z]);
    }
  }
  for (let step = 0; step < 12; step++) {
    const [low, high] = [step * 1.7, (step + 1) * 1.7];
    const side = step % 2 ? 1 : -1;
    const from = new Vector3(-size * side, low, size);
    const to = new Vector3(size * side, high, size);
    addRod(mast, from, to, 0.08, yellow);
    const across = createBlock(2 * size, 0.14, 0.14);
    addPart(mast, across, yellow, [0, high, size]);
  }
}

/** Two containers next to each other, and two more below them. */
function buildContainers(
  plan: Object3D,
  halfWidth: number,
  roofHalfDepth: number,
): void {
  const looks = [
    { z: -roofHalfDepth / 2, roof: "#aeb8b2", wall: "#2f7f92", rib: "#1f5a6c" },
    { z: roofHalfDepth / 2, roof: "#c4bda8", wall: "#c9502a", rib: "#9a3a1c" },
  ] as const;
  const width = 2 * halfWidth;
  for (const { z, roof, wall, rib } of looks) {
    const container = addThing(plan, [0, 0, z]);
    giveTone(container, wallTone);
    const box = createBlock(width, containerHeight, roofHalfDepth);
    addPart(container, box, cel(wall), [0, -containerHeight / 2, 0]);
    const top = createBlock(width, 0.06, roofHalfDepth - 0.01);
    giveTone(addPart(container, top, cel(roof), [0, -0.024, 0]), "NONE");
    const groove = flat("#94968c", { isPulledForward: true });
    for (let line = 1; line < width / 0.62; line++) {
      const x = line * 0.62 - halfWidth;
      const strip = createPanel(0.05, roofHalfDepth - 0.5);
      const place = [x, 0.006, 0] as const;
      giveTone(layDown(addDecal(container, strip, groove, place)), "NONE");
    }
    for (const end of [-1, 1]) {
      const beam = createBlock(width + 0.08, 0.2, 0.16);
      const place = [0, -0.1, (end * roofHalfDepth) / 2 - end * 0.07] as const;
      addPart(container, beam, cel(rib), place);
    }
    if (z < 0) continue;
    for (let bar = 0; bar < width / 0.42; bar++) {
      const strip = createBlock(0.2, containerHeight - 0.5, 0.1);
      const x = (bar + 0.5) * 0.42 - halfWidth;
      addPart(container, strip, cel(rib), [
        x,
        -containerHeight / 2 - 0.05,
        roofHalfDepth / 2 + 0.02,
      ]);
    }
  }
  const lower = addThing(plan, [0.5, -1.5 * containerHeight, 0]);
  giveTone(lower, cityTone);
  const below = createBlock(width - 0.4, containerHeight - 0.1, 5.4);
  addPart(lower, below, cel("#6b7a3a"));
}

const tapeStripes: Drawing = {
  width: 512,
  height: 16,
  draw(context) {
    for (let stripe = 0; stripe < 32; stripe++) {
      context.fillStyle = stripe % 2 ? palette.red : palette.bone;
      context.fillRect(stripe * 16, 0, 16, 16);
    }
  },
};

/** Barrier tape. Nobody has ever been stopped by it, but it looks official. */
function buildBarrier(
  plan: Object3D,
  halfWidth: number,
  roofHalfDepth: number,
): void {
  const barrier = addThing(plan);
  const [x, z] = [halfWidth - 0.06, roofHalfDepth - 0.06];
  const height = 0.78;
  const postAt = (postX: number, postZ: number, high: number) => {
    const post = createCylinder(0.05, 0.05, high, 8);
    addPart(barrier, post, cel(palette.bone), [postX, high / 2, postZ]);
  };
  const count = 6;
  for (let post = 0; post <= count; post++) {
    postAt(((post / count) * 2 - 1) * x, -z, height);
  }
  for (const side of [-1, 1]) postAt(side * x, 0, height);
  const paint = cel("#ffffff", { drawing: tapeStripes });
  const back = createBlock(2 * x, 0.13, 0.02);
  addPart(barrier, back, paint, [0, height - 0.1, -z]).castShadow = false;
  for (const side of [-1, 1]) {
    const flank = createBlock(2 * z, 0.13, 0.02);
    const tape = addPart(barrier, flank, paint, [side * x, height - 0.1, 0]);
    tape.rotation.y = Math.PI / 2;
    tape.castShadow = false;
    postAt(side * x, z, height);
  }
  // In front, it would only be in the way of the audience.
  const kerb = createBlock(2 * x + 0.1, 0.14, 0.14);
  addPart(barrier, kerb, cel(palette.acid), [0, 0.07, z]);
  for (let mark = 0; mark < 2 * x; mark += 1) {
    const block = createBlock(0.42, 0.15, 0.15);
    addPart(barrier, block, cel(palette.ink), [mark - x + 0.4, 0.07, z]);
  }
}
