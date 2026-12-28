import type { Object3D } from "three";
import {
  blackIce as rules,
  type IceRink,
} from "../../../shared/minigames/black-ice.ts";
import type { Pawn } from "../../../shared/movement.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  addThing,
  layDown,
  type Position,
} from "../ink/parts.ts";
import { addCrate } from "../district/props.ts";
import { addHangingLamp } from "../minigame/hall-props.ts";
import {
  createBox,
  createCone,
  createCutout,
  createDisc,
  createPanel,
  createSlab,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";

/** The hall lies lower than the basin with the ice. */
const floorY = -0.75;
const waterY = -0.42;
/** Where the stones around the plate begin and end. */
function findKerb({ plateRadius }: IceRink): { inner: number; outer: number } {
  return {
    inner: plateRadius + 0.38,
    outer: plateRadius + rules.homeDistance + 0.78,
  };
}
const wallZ = -10.4;

/** The cold store around the ice. Nothing in here moves. */
export function buildColdHall(hall: Object3D, rink: IceRink): void {
  const floor = createPanel(60, 40);
  layDown(addPart(hall, floor, cel("#2f5f70"), [0, floorY, 4]));
  addPart(hall, createPanel(60, 16), cel("#4d7f91"), [0, 5, wallZ]);
  for (let rib = -12; rib <= 12; rib++) {
    const shape = createBox(0.2, 9, 0.2, 0.02);
    addPart(hall, shape, cel("#3f6e80"), [rib * 1.55, 3.4, wallZ + 0.1]);
  }
  addDoor(hall, [-4.9, floorY, wallZ + 0.25], false);
  addDoor(hall, [0, floorY, wallZ + 0.25], true);
  addDoor(hall, [4.9, floorY, wallZ + 0.25], false);
  addIcicles(hall);
  buildBasin(hall, rink);
  for (const pawn of rink.createPawns()) addSlide(hall, rink, pawn);
  addFrost(hall);
  addStores(hall);
  addHangingLamp(hall, [-8.6, 5.2, -4.6], floorY);
  addHangingLamp(hall, [8.8, 5.2, -4.2], floorY);
}

/** Where the cold has settled on the floor. */
function addFrost(hall: Object3D): void {
  const { between } = createRandom(31);
  for (const [x, z, size] of [
    [-6.6, -1.6, 1.5],
    [-7.2, 2.6, 1.1],
    [6.8, -1.9, 1.3],
    [7.4, 2.4, 1.6],
    [-2.6, -7.2, 1.5],
    [3, -6.8, 1.2],
    [-5.2, 5.4, 1.2],
    [5.6, 5.2, 1],
  ] as const) {
    const corners = Array.from({ length: 11 }, (_, corner): FlatPoint => {
      const angle = (corner / 11) * 2 * Math.PI;
      const radius = size * between(0.6, 1.1);
      return [Math.cos(angle) * radius, Math.sin(angle) * radius * 0.7];
    });
    const paint = flat("#6fa5b4");
    const place: Position = [x, floorY + 0.01, z];
    layDown(addDecal(hall, createCutout(corners), paint, place));
  }
}

function addDoor(hall: Object3D, place: Position, isOpen: boolean): void {
  const door = addThing(hall, place);
  const frame = createBox(3, 3.9, 0.3, 0.05);
  addPart(door, frame, cel("#27506a"), [0, 1.95, 0]);
  if (isOpen) {
    addDecal(door, createPanel(2.4, 3.4), flat("#bff3ff"), [0, 1.75, 0.16]);
    const mist: FlatPoint[] = [
      [-1.2, -0.1],
      [1.2, -0.1],
      [1.2, 0.7],
      [0.5, 1.1],
      [-0.2, 0.7],
      [-0.8, 0.95],
      [-1.2, 0.6],
    ];
    addDecal(door, createCutout(mist), flat("#f4ffff"), [0, 0.1, 0.17]);
    return;
  }
  const leaf = createBox(2.5, 3.5, 0.18, 0.04);
  addPart(door, leaf, cel("#c9dcdc"), [0, 1.75, 0.14]);
  const handle = createBox(0.14, 1, 0.2, 0.03);
  addPart(door, handle, cel(palette.red), [0.9, 1.7, 0.32]);
  for (const y of [0.6, 2.9]) {
    const hinge = createBox(0.6, 0.16, 0.08, 0.02);
    addPart(door, hinge, cel(palette.steel), [-1, y, 0.26]);
  }
}

function addIcicles(hall: Object3D): void {
  const beam = addThing(hall, [0, 3.7, wallZ + 0.6]);
  addPart(beam, createBox(40, 0.5, 0.6, 0.04), cel("#27506a"));
  for (let icicle = 0; icicle < 64; icicle++) {
    // Mixes short and long ones without any visible pattern.
    const length = 0.35 + ((icicle * 37) % 11) * 0.09;
    const part = addPart(beam, createCone(0.13, length, 6), cel("#e4fbff"), [
      (icicle - 31.5) * 0.52,
      -0.2 - length / 2,
      0.2,
    ]);
    part.rotation.x = Math.PI;
  }
}

/** One stone of a ring, seen from above. */
function cutStone(
  inner: number,
  outer: number,
  from: number,
  to: number,
): FlatPoint[] {
  const at = (radius: number, angle: number): FlatPoint => [
    Math.cos(angle) * radius,
    Math.sin(angle) * radius,
  ];
  const steps = [0, 1 / 3, 2 / 3, 1].map((share) => from + (to - from) * share);
  return [
    ...steps.map((angle) => at(outer, angle)),
    ...steps.toReversed().map((angle) => at(inner, angle)),
  ];
}

/** Water all around the ice, and stones on which everybody stands. */
function buildBasin(hall: Object3D, rink: IceRink): void {
  const kerb = findKerb(rink);
  const water = createDisc(kerb.inner + 0.1, 48);
  layDown(addPart(hall, water, cel(palette.water), [0, waterY, 0]));
  for (const [distance, from, length] of [
    [0.26, 0.3, 0.5],
    [0.2, 1.5, 0.35],
    [0.28, 2.6, 0.6],
    [0.22, 3.9, 0.4],
    [0.28, 5.1, 0.5],
  ] as const) {
    const middle = rink.plateRadius + distance;
    const glint = createCutout(
      cutStone(middle - 0.025, middle + 0.025, from, from + length),
    );
    const paint = flat("#8fd8ea");
    layDown(addDecal(hall, glint, paint, [0, waterY + 0.01, 0]));
  }
  const basin = addThing(hall);
  const stoneCount = 28;
  const angle = (2 * Math.PI) / stoneCount;
  const height = -floorY;
  for (let stone = 0; stone < stoneCount; stone++) {
    const corners = cutStone(
      kerb.inner,
      kerb.outer,
      stone * angle,
      (stone + 0.985) * angle,
    );
    const shade = stone % 3 === 0 ? "#8ba39f" : palette.concrete;
    const part = addPart(basin, createSlab(corners, height), cel(shade));
    part.rotation.x = -Math.PI / 2;
    part.position.y = floorY;
  }
  // Nobody shall say that there was no warning.
  const markCount = 56;
  for (let mark = 0; mark < markCount; mark++) {
    const from = (mark * 2 * Math.PI) / markCount;
    const corners = cutStone(
      kerb.inner + 0.02,
      kerb.inner + 0.16,
      from,
      from + Math.PI / markCount,
    );
    const paint = flat(mark % 2 ? palette.acid : palette.ink, {
      isPulledForward: true,
    });
    layDown(addDecal(hall, createCutout(corners), paint, [0, 0.006, 0]));
  }
}

/** Boards from the stones to the ice, one for everybody. */
function addSlide(
  hall: Object3D,
  rink: IceRink,
  { facingX, facingZ }: Pawn,
): void {
  const slide = addThing(hall);
  slide.rotation.y = Math.atan2(facingX, facingZ);
  const from = -(findKerb(rink).inner + 0.12);
  const to = -(rink.plateRadius - 0.02);
  for (let board = 0; board < 4; board++) {
    const shape = createBox(0.25, 0.07, to - from, 0.015);
    const color = board % 2 ? palette.plank : palette.palePlank;
    addPart(slide, shape, cel(color), [
      (board - 1.5) * 0.27,
      -0.036,
      (from + to) / 2,
    ]);
  }
}

/** Blocks that nobody has pushed yet, and what else has to stay cold. */
function addStores(hall: Object3D): void {
  for (const [x, height, z, size, turn] of [
    [-5.6, 0, -5.9, 1.3, 0.2],
    [-7.6, 0, -5.5, 1.3, -0.12],
    [-6.6, 1.3, -5.8, 1.15, 0.4],
    [5.4, 0, -6.2, 1.3, -0.2],
    [7.4, 0, -5.7, 1.35, 0.15],
    [6.3, 1.3, -6, 1.1, -0.45],
    [-7.6, 0, 0.4, 1.2, 0.25],
    [7.8, 0, 0.9, 1.25, -0.3],
    [7.7, 1.25, 0.8, 1, 0.15],
  ] as const) {
    addStoredIce(hall, [x, floorY + height, z], size, turn);
  }
  addCrate(hall, [-6.8, floorY, 3.9], 1.2, 0.3);
  addCrate(hall, [-8.3, floorY, 3.2], 1.2, -0.1);
  addCrate(hall, [6.9, floorY, 4.4], 1.15, -0.25);
}

function addStoredIce(
  hall: Object3D,
  place: Position,
  size: number,
  turn: number,
): void {
  const block = addThing(hall, place, turn);
  const shape = createBox(size * 1.35, size, size, 0.07);
  addPart(block, shape, cel("#a9dfec"), [0, size / 2, 0]);
  for (const [x, y, length] of [
    [-0.3, 0.74, 0.5],
    [-0.2, 0.58, 0.25],
  ] as const) {
    const glint = createPanel(size * length, 0.07);
    const front = size * 0.506;
    addDecal(block, glint, flat("#ffffff"), [size * x, size * y, front]);
  }
}
