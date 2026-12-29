import { type Object3D, Vector3 } from "three";
import {
  floorHalfWidth,
  roomHalfDepth,
  roomHalfWidth,
  shortCircuit,
} from "../../../shared/minigames/short-circuit.ts";
import { addCrate, createHazardStripes } from "../district/props.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addGroup,
  addPart,
  addThing,
  layDown,
  type Position,
} from "../ink/parts.ts";
import {
  createBall,
  createBox,
  createCutout,
  createCylinder,
  createDisc,
  createPanel,
  createRing,
  createTube,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { createTone, giveTone } from "../minigame/emphasis.ts";
import { addHangingLamp } from "../minigame/hall-props.ts";
import { boltSign } from "./bolt.ts";
import { pitY, stepHeight, stepZ, wallZ } from "./measures.ts";

const { matWidth, plateSize, columnCount } = shortCircuit;
const depth = 2 * roomHalfDepth;

const cellarTone = createTone("surroundings", "#4b3f63");
const machineTone = createTone("setting", "#5f7a72");

/** The cellar below the market, where its current comes from. Nothing moves. */
export function buildRoom(room: Object3D): void {
  addPit(room);
  for (const side of [-1, 1]) addMat(room, side);
  addTransformer(giveTone(addGroup(room), machineTone));
  buildSurroundings(giveTone(addGroup(room), cellarTone));
}

function buildSurroundings(room: Object3D): void {
  addShell(room);
  addPipes(room);
  for (const side of [-1, 1]) {
    addHangingLamp(room, [side * 7.4, 5.4, -4.8], stepHeight);
    addCabinet(room, side * 6.9, side);
  }
  addDrum(room, [-9.5, 0, -3.1], 0.95, 0.5);
  addDrum(room, [9.7, 0, 3.1], 1.05, -0.3);
  addCrate(room, [9.6, 0, -0.9], 1.25, -0.2);
  addCrate(room, [9.75, 1.25, -1], 0.95, 0.25);
  addCrate(room, [-12.2, 0, -3.4], 1.25, 0.2);
  addCrate(room, [-9.7, 0, 0.6], 1.15, 0.15);
  addPuddle(room, [-9.4, 0.012, 3.6], 1.1);
}

function addShell(room: Object3D): void {
  const wall = createPanel(60, 20);
  addPart(room, wall, cel("#46395c"), [0, 6, wallZ]);
  const random = createRandom(12);
  // Some bricks show where the plaster came off.
  for (let brick = 0; brick < 60; brick++) {
    const row = Math.floor(random.between(0, 14));
    const shape = createPanel(random.between(0.4, 0.62), 0.2);
    const x = random.between(-13, 13);
    addDecal(room, shape, cel(brick % 3 ? "#3a2f4e" : "#57486f"), [
      x,
      0.7 + row * 0.27,
      wallZ + 0.02,
    ]);
  }
  const skirting = createPanel(60, 1.1);
  addDecal(room, skirting, cel("#2c2438"), [0, 0.55, wallZ + 0.015]);
  const ground = cel("#34304a");
  // Around the pit, not above it.
  const front = createPanel(60, 14);
  layDown(addPart(room, front, ground, [0, 0, roomHalfDepth + 7]));
  const back = createPanel(60, 4);
  layDown(addPart(room, back, ground, [0, 0, -roomHalfDepth - 2]));
  for (const side of [-1, 1]) {
    const flank = createPanel(20, depth);
    layDown(addPart(room, flank, ground, [side * (floorHalfWidth + 10), 0, 0]));
  }
  const curb = createBox(2 * roomHalfWidth + 0.5, 0.16, 0.24, 0.03);
  addPart(room, curb, cel(palette.acid), [0, 0.02, roomHalfDepth + 0.12]);
  const blockCount = 28;
  for (let block = 0; block < blockCount; block++) {
    const width = (2 * roomHalfWidth) / blockCount;
    const shape = createBox(width * 0.5, 0.18, 0.26, 0.02);
    addPart(room, shape, cel(palette.ink), [
      -roomHalfWidth + (block + 0.5) * width,
      0.02,
      roomHalfDepth + 0.12,
    ]);
  }
  const step = createBox(2 * roomHalfWidth + 6, stepHeight, 2.75, 0.04);
  addPart(room, step, cel("#4d4766"), [0, stepHeight / 2, stepZ - 1.35]);
}

/** Between the plates, one sees where the cables run. */
function addPit(room: Object3D): void {
  const bottom = createPanel(2 * floorHalfWidth, depth);
  layDown(addPart(room, bottom, cel("#15101d"), [0, pitY, 0]));
  for (let column = 0; column <= columnCount; column++) {
    const x = -floorHalfWidth + column * plateSize;
    const beam = createBox(0.06, 0.3, depth, 0.01);
    addPart(room, beam, cel("#2a2338"), [x, -0.22, 0]);
  }
}

/** Rubber, and green like every way out. The only place where a shock is somebody else's problem. */
function addMat(room: Object3D, side: number): void {
  const x = side * (floorHalfWidth + matWidth / 2);
  const mat = addThing(room, [x, -0.05, 0]);
  addPart(mat, createBox(matWidth - 0.06, 0.12, depth, 0.03), cel("#5d8a74"));
  const ribCount = 15;
  for (let rib = 0; rib < ribCount; rib++) {
    const z = ((rib + 0.5) / ribCount - 0.5) * (depth - 0.3);
    const shape = createPanel(matWidth - 0.75, 0.13);
    layDown(addDecal(mat, shape, cel("#74a088"), [side * 0.12, 0.066, z]));
  }
  const stripes = createHazardStripes(depth, 0.26, 20);
  const edge = createPanel(depth, 0.26);
  const strip = layDown(
    addDecal(mat, edge, cel("#ffffff", { drawing: stripes }), [
      -side * (matWidth / 2 - 0.19),
      0.068,
      0,
    ]),
  );
  strip.rotation.z = Math.PI / 2;
}

const housing = "#4f7d6a";
const darkHousing = "#355a4d";

/** Hums, sparks and is older than everybody who works here. */
function addTransformer(room: Object3D): void {
  const machine = addThing(room, [0, stepHeight, wallZ + 1.35]);
  addPart(machine, createBox(5, 1.6, 1.6, 0.07), cel(housing), [0, 0.9, 0]);
  addPart(
    machine,
    createBox(5.3, 0.24, 1.8, 0.05),
    cel(darkHousing),
    [0, 1.75, 0],
  );
  addPart(
    machine,
    createBox(5.3, 0.22, 1.8, 0.04),
    cel(darkHousing),
    [0, 0.12, 0],
  );
  for (const side of [-1, 1]) {
    for (let fin = 0; fin < 6; fin++) {
      const shape = createBox(0.1, 1.25, 0.34, 0.03);
      addPart(machine, shape, cel(fin % 2 ? "#639682" : housing), [
        side * (1.35 + fin * 0.2),
        0.92,
        0.9,
      ]);
    }
  }
  const sign = createCutout([
    [-0.62, -0.5],
    [0.62, -0.5],
    [0, 0.6],
  ]);
  addPart(machine, sign, cel(palette.ink), [0, 0.92, 0.83]);
  const inside = createCutout([
    [-0.47, -0.41],
    [0.47, -0.41],
    [0, 0.42],
  ]);
  addDecal(machine, inside, flat(palette.acid), [0, 0.92, 0.84]);
  const bolt = addDecal(
    machine,
    createCutout(boltSign),
    flat(palette.ink),
    [0, 0.94, 0.85],
  );
  bolt.scale.setScalar(0.5);
  for (const x of insulatorXs) addInsulator(room, x);
}

const insulatorXs = [-1.75, 0, 1.75];
const insulatorSize = 0.72;
export const insulatorTop = stepHeight + 1.85 + 1.2 * insulatorSize;
export const insulatorZ = wallZ + 1.35;

/** Brown porcelain in many rings, with a copper ball on top. */
function addInsulator(room: Object3D, x: number): void {
  const insulator = addThing(room, [x, stepHeight + 1.85, insulatorZ]);
  insulator.scale.setScalar(insulatorSize);
  addPart(
    insulator,
    createCylinder(0.13, 0.16, 1, 14),
    cel("#7a3f22"),
    [0, 0.5, 0],
  );
  for (let ring = 0; ring < 4; ring++) {
    const radius = 0.36 - ring * 0.035;
    const disc = createCylinder(radius * 0.72, radius, 0.13, 22);
    addPart(insulator, disc, cel(ring % 2 ? "#a4552b" : "#8a4524"), [
      0,
      0.16 + ring * 0.23,
      0,
    ]);
  }
  addPart(insulator, createBall(0.2, 18, 12), cel("#d98a3a"), [0, 1.16, 0]);
}

/** Thick cables hang from the machine to both sides and end in the pit. */
function addPipes(room: Object3D): void {
  const rubber = cel("#1f1a28");
  const copper = cel("#b5602c");
  const lay = (points: Position[], radius: number, paint = rubber) => {
    const cable = createTube(
      points.map((point) => new Vector3(...point)),
      { radius, segments: 40, sides: 10 },
    );
    addPart(room, cable, paint);
  };
  const z = insulatorZ;
  for (const side of [-1, 1]) {
    const start: Position = [side * 1.75, insulatorTop - 0.05, z];
    lay(
      [
        start,
        [side * 3.1, insulatorTop - 0.75, z + 0.1],
        [side * 4.7, insulatorTop - 0.4, z - 0.3],
        [side * 5.9, insulatorTop - 0.95, z - 0.5],
        [side * 6.6, 2.5, z - 0.4],
      ],
      0.075,
    );
    lay(
      [
        [side * 2.3, stepHeight + 0.3, z + 0.8],
        [side * 3, stepHeight + 0.12, z + 1.3],
        [side * 3.6, stepHeight + 0.1, z + 1.7],
        [side * 3.4, 0.12, stepZ + 0.3],
        [side * 3.3, -0.4, -roomHalfDepth + 0.1],
      ],
      0.13,
    );
  }
  const along = createCylinder(0.13, 0.13, 40, 12);
  const pipe = addPart(room, along, copper, [0, 4.15, wallZ + 0.22]);
  pipe.rotation.z = Math.PI / 2;
  for (let clamp = -3; clamp <= 3; clamp++) {
    const shape = createBox(0.16, 0.42, 0.3, 0.02);
    addPart(room, shape, cel(palette.iron), [clamp * 3.4, 4.15, wallZ + 0.2]);
  }
}

/** Fuses, meters and a door nobody ever closes. */
function addCabinet(room: Object3D, x: number, side: number): void {
  const cabinet = addThing(room, [x, stepHeight, wallZ + 0.55]);
  addPart(
    cabinet,
    createBox(1.9, 2.5, 0.8, 0.05),
    cel("#7c8794"),
    [0, 1.25, 0],
  );
  addDecal(cabinet, createPanel(1.6, 2.1), cel("#2b2536"), [0, 1.3, 0.41]);
  for (let row = 0; row < 2; row++) {
    for (let column = 0; column < 4; column++) {
      const fuse = createCylinder(0.12, 0.12, 0.16, 14);
      const part = addPart(cabinet, fuse, cel(palette.bone), [
        -0.54 + column * 0.36,
        0.75 + row * 0.42,
        0.45,
      ]);
      part.rotation.x = Math.PI / 2;
      const isBlown = (row * 4 + column) % 3 === 0;
      const eye = createDisc(0.055, 12);
      const color = isBlown ? palette.ink : palette.red;
      addDecal(cabinet, eye, flat(color), [
        -0.54 + column * 0.36,
        0.75 + row * 0.42,
        0.54,
      ]);
    }
  }
  const gauge = createDisc(0.36, 28);
  addPart(cabinet, gauge, cel(palette.bone), [0, 1.86, 0.43]);
  addPart(
    cabinet,
    createRing(0.36, 0.045, 8, 28),
    cel(palette.iron),
    [0, 1.86, 0.44],
  );
  const needle = createPanel(0.05, 0.3);
  const hand = addDecal(cabinet, needle, flat(palette.red), [
    side * 0.09,
    1.93,
    0.45,
  ]);
  hand.rotation.z = -side * 0.8;
  const door = createBox(0.08, 2.3, 0.95, 0.03);
  const leaf = addPart(cabinet, door, cel("#93a0ab"), [side * 1.08, 1.25, 0.8]);
  leaf.rotation.y = side * 0.3;
}

/** A wooden drum with what is left of a cable. */
function addDrum(
  room: Object3D,
  [x, y, z]: Position,
  radius: number,
  turn: number,
): void {
  const drum = addThing(room, [x, y + radius, z], turn);
  const across = (part: Object3D) => {
    part.rotation.x = Math.PI / 2;
  };
  across(
    addPart(
      drum,
      createCylinder(radius * 0.72, radius * 0.72, 0.9, 26),
      cel("#1f1a28"),
    ),
  );
  for (const end of [-1, 1]) {
    const cheek = createCylinder(radius, radius, 0.13, 26);
    across(addPart(drum, cheek, cel(palette.plank), [0, 0, end * 0.5]));
    const hub = createCylinder(0.2, 0.2, 0.17, 16);
    across(addPart(drum, hub, cel(palette.iron), [0, 0, end * 0.5]));
    for (let board = -1; board <= 1; board++) {
      const joint = createPanel(0.025, 1.8 * radius * (board === 0 ? 1 : 0.82));
      addDecal(drum, joint, cel(palette.oldWood), [
        board * radius * 0.5,
        0,
        end * 0.5 + 0.072,
      ]);
    }
  }
}

/** Water next to all this. Nobody has ever called an electrician. */
function addPuddle(room: Object3D, position: Position, radius: number): void {
  const puddle = layDown(
    addDecal(room, createDisc(radius, 26), cel("#2f5a78"), position),
  );
  puddle.scale.y = 0.55;
  const [x, y, z] = position;
  const glint = layDown(
    addDecal(room, createPanel(0.6, 0.07), flat("#9fd4ea"), [
      x - 0.2,
      y + 0.004,
      z - 0.2,
    ]),
  );
  glint.rotation.z = 0.08;
}
