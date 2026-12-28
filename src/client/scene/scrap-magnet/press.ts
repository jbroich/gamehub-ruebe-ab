import { type Bone, MathUtils, type Object3D } from "three";
import { scrapMagnet as rules } from "../../../shared/minigames/scrap-magnet.ts";
import { createHazardStripes } from "../district/props.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  addThing,
  layDown,
  type Position,
  type Thing,
} from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBox,
  createCylinder,
  createPanel,
} from "../shapes/geometries.ts";

const { halfWidth } = rules.yard;
const depth = 2 * rules.pressHalfDepth;
const width = 1.9;
/** Both of them begin right behind the edge of the yard. */
const middleX = halfWidth + 0.12 + width / 2;
export const pressSides = [-1, 1] as const;
type Side = (typeof pressSides)[number];
const troughHeight = 0.62;
/** How high the ram hangs, and how low it gets. */
const ramHeights = { high: 2.45, low: 1.15 } as const;
/** In steps: how long somebody's scrap flies, */
export const throwSteps = 8;
/** and how long the ram needs down and back up. */
const slamSteps = 5;
const riseSteps = 18;

/** The middle of the trough on that side, where all scrap ends. */
export function findPressMouth(side: number): Position {
  return [side * middleX, troughHeight + 0.15, 0];
}

/** The parts of the press on one side that never move. */
export function buildPress(yard: Object3D, side: Side): void {
  const press = addThing(yard, [side * middleX, 0, 0]);
  /** To the yard. */
  const front = -side;
  const red = cel(palette.rust);
  const dark = cel(palette.darkRust);
  const iron = cel(palette.iron);
  const base = createBox(width, troughHeight, depth + 0.5, 0.05);
  addPart(press, base, dark, [0, troughHeight / 2, 0]);
  const bed = createBox(width - 0.2, 0.06, depth - 0.1, 0.02);
  addPart(press, bed, iron, [front * 0.1, troughHeight + 0.02, 0]);
  for (const end of [-1, 1]) {
    const z = end * (depth / 2 + 0.14);
    const cheek = createBox(width, 0.6, 0.24, 0.04);
    addPart(press, cheek, red, [0, troughHeight + 0.28, z]);
    for (const x of [-0.62, 0.62]) {
      const column = createCylinder(0.11, 0.11, 2.9, 16);
      addPart(press, column, cel(palette.steel), [x, 2, z]);
    }
  }
  const back = createBox(0.24, 1.1, depth + 0.5, 0.04);
  const backX = front * (0.1 - width / 2);
  addPart(press, back, red, [backX, troughHeight + 0.4, 0]);
  const head = createBox(width + 0.1, 0.72, depth + 0.7, 0.08);
  addPart(press, head, red, [0, 3.55, 0]);
  const cylinder = createCylinder(0.34, 0.34, 0.7, 24);
  addPart(press, cylinder, iron, [0, 4.1, 0]);
  const stripes = flat("#ffffff", {
    drawing: createHazardStripes(depth, 0.26, 12),
  });
  const edge = addDecal(press, createPanel(depth, 0.26), stripes);
  edge.position.set(front * (width / 2 + 0.006), troughHeight - 0.18, 0);
  edge.rotation.y = (front * Math.PI) / 2;
  addScale(press);
  addUnloading(yard, side);
}

/** So many lamps show how far both presses are. */
const lampCount = 30;

/** The last lamp has to wait until it is really over. */
function countLamps(pressed: number): number {
  if (pressed >= rules.target) return lampCount;
  const share = pressed / rules.target;
  return Math.min(lampCount - 1, Math.ceil(share * lampCount));
}

/** A board beside the press that is full of lamps. */
const scale = { z: depth / 2 + 0.31, bottom: 0.78, height: 2.35 };

function addScale(press: Thing): void {
  const board = createBox(0.72, scale.height + 0.2, 0.08, 0.03);
  const middle = scale.bottom + scale.height / 2;
  addPart(press, board, cel(palette.signboard), [0, middle, scale.z]);
}

function lampY(index: number): number {
  return scale.bottom + ((index + 0.5) / lampCount) * scale.height;
}

/** Painted on the ground: whoever stands in here gets rid of everything. */
function addUnloading(yard: Object3D, side: Side): void {
  const inner = rules.pressX - 0.5;
  const length = halfWidth - inner;
  const paint = flat(palette.acid);
  const halfDepth = rules.pressHalfDepth;
  for (const z of [-halfDepth, halfDepth]) {
    const line = createPanel(length, 0.1);
    const x = side * (inner + length / 2);
    layDown(addDecal(yard, line, paint, [x, 0.009, z]));
  }
  const front = createPanel(0.1, 2 * halfDepth + 0.1);
  layDown(addDecal(yard, front, paint, [side * inner, 0.009, 0]));
  for (const z of [-0.75, 0, 0.75]) {
    // Arrows, towards the press.
    for (const end of [-1, 1]) {
      const stroke = createPanel(0.5, 0.11);
      const place: Position = [side * 5.95, 0.009, z + end * 0.15];
      const part = layDown(addDecal(yard, stroke, paint, place));
      part.rotation.z = -side * end * 0.7;
    }
  }
}

/** For so many lamps, a cube comes out. */
const lampsPerCube = 5;

/** The ram, the lamps, and the cubes that come out, all on one side. */
export class Press {
  readonly #side: Side;
  readonly #ram: Bone;
  readonly #lamps: readonly Bone[];
  readonly #cubes: readonly Bone[];

  constructor(pieces: Pieces, side: Side) {
    this.#side = side;
    this.#ram = pieces.add((ram) => {
      const block = createBox(width - 0.3, 0.62, depth - 0.2, 0.05);
      addPart(ram, block, cel(palette.slate));
      const rod = createCylinder(0.2, 0.2, 2.2, 18);
      addPart(ram, rod, cel(palette.steel), [0, 1.3, 0]);
      const lip = createBox(width - 0.22, 0.12, depth - 0.12, 0.03);
      addPart(ram, lip, cel(palette.acid), [0, -0.27, 0]);
    });
    this.#lamps = Array.from({ length: lampCount }, () =>
      pieces.add((lamp) => {
        const shape = createPanel(0.52, (scale.height / lampCount) * 0.68);
        addDecal(lamp, shape, flat(palette.acid));
      }),
    );
    const cubeCount = Math.floor(lampCount / lampsPerCube / 2);
    this.#cubes = Array.from({ length: cubeCount }, (_, index) =>
      pieces.add((cube) => buildCube(cube, index)),
    );
  }

  /**
   * @param age Steps since somebody has thrown something into this one.
   * @returns whether the ram has just come down.
   */
  show(pressed: number, age: number): boolean {
    const litCount = countLamps(pressed);
    this.#lamps.forEach((lamp, index) => {
      if (index >= litCount) return hidePiece(lamp);
      lamp.position.set(this.#side * middleX, lampY(index), scale.z + 0.05);
      lamp.scale.setScalar(1);
    });
    this.#cubes.forEach((cube, index) => {
      // Both presses take turns with them.
      const number = 2 * index + (this.#side < 0 ? 1 : 2);
      if (number * lampsPerCube > litCount) return hidePiece(cube);
      const [column, level] = [index % 2, Math.floor(index / 2)];
      cube.position.set(
        this.#side * (middleX + 0.45 - column * 0.82),
        0.36 + level * 0.72,
        3.15 + (index % 3) * 0.08,
      );
      cube.rotation.y = index * 0.4 - 0.3;
      cube.scale.setScalar(1);
    });
    const { high, low } = ramHeights;
    const since = age - throwSteps;
    const down = MathUtils.clamp(since / slamSteps, 0, 1) ** 2;
    const back = MathUtils.clamp((since - slamSteps - 5) / riseSteps, 0, 1);
    const y = MathUtils.lerp(high, low, down * (1 - back));
    this.#ram.position.set(this.#side * middleX, y, 0);
    return since >= slamSteps && since < slamSteps + 2;
  }
}

/** What is left of four pieces of scrap. */
export function buildCube(cube: Thing, number: number): void {
  const colors = ["#8fa3a8", "#c97a3c", "#2c93b8", "#a8442a"];
  const color = (offset: number) =>
    cel(colors[(number + offset) % colors.length] ?? palette.steel);
  addPart(cube, createBox(0.7, 0.7, 0.7, 0.06), color(0));
  for (const [x, y, z, w, h, d, offset] of [
    [0.1, 0.12, 0.33, 0.42, 0.2, 0.08, 1],
    [-0.16, -0.17, 0.34, 0.3, 0.16, 0.08, 2],
    [0.34, -0.1, 0.05, 0.08, 0.3, 0.4, 3],
    [0.05, 0.34, 0, 0.44, 0.07, 0.3, 1],
    [-0.34, 0.1, -0.05, 0.08, 0.26, 0.34, 2],
  ] as const) {
    addPart(cube, createBox(w, h, d, 0.02), color(offset), [x, y, z]);
  }
}
