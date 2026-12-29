import { type Bone, MathUtils, type Object3D } from "three";
import {
  scrapMagnet as rules,
  type Scrapyard,
} from "../../../shared/minigames/scrap-magnet.ts";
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

type Plan = Scrapyard["plan"];
/** Whoever is a bit next to it hits it as well. */
export const pressHalfDepth = rules.pressHalfDepth - 0.2;
const depth = 2 * pressHalfDepth;
const width = 1.9;
/** Both of them begin right behind the edge of the yard. */
const findMiddle = ({ halfWidth }: Plan) => halfWidth + 0.12 + width / 2;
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
export function findPressMouth(plan: Plan, side: number): Position {
  return [side * findMiddle(plan), troughHeight + 0.15, 0];
}

/** The parts of the press on one side that never move. */
export function buildPress(yard: Object3D, plan: Plan, side: Side): void {
  const press = addThing(yard, [side * findMiddle(plan), 0, 0]);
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
  addUnloading(yard, plan, side);
}

/** A board beside the press, with one lamp for every cube. */
const scale = { z: depth / 2 + 0.31, bottom: 0.78, height: 2.35 };

function addScale(press: Thing): void {
  const board = createBox(0.72, scale.height + 0.2, 0.08, 0.03);
  const middle = scale.bottom + scale.height / 2;
  addPart(press, board, cel(palette.signboard), [0, middle, scale.z]);
}

function lampY(index: number, count: number): number {
  return scale.bottom + ((index + 0.5) / count) * scale.height;
}

/** Painted on the ground: whoever stands in here gets rid of everything. */
function addUnloading(yard: Object3D, { halfWidth }: Plan, side: Side): void {
  // Whoever touches the line is already there.
  const inner = halfWidth - rules.pressDepth - 0.2;
  const length = halfWidth - inner;
  // Red like the press it belongs to, because yellow is where the magnet is.
  const paint = flat(palette.rust);
  const halfDepth = pressHalfDepth;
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
      const place: Position = [
        side * (inner + length / 2),
        0.009,
        z + end * 0.15,
      ];
      const part = layDown(addDecal(yard, stroke, paint, place));
      part.rotation.z = -side * end * 0.7;
    }
  }
}

/** So many cubes lie in a row, and so many rows on top of each other. */
const rowLength = 3;
const mostCubes = 12;
/** So long after the ram came down, a cube is on its way to the others. */
const jumpSteps = 14;

/** What somebody has thrown into this press, and what came of it. */
export interface PressState {
  /** The cubes of both presses together. */
  readonly pressed: number;
  /** The cubes of this one. */
  readonly made: number;
  /** Steps since the latest scrap for it left somebody's hands. */
  readonly age: number;
}

/** The ram, the lamps, and the cubes that come out, all on one side. */
export class Press {
  readonly #plan: Plan;
  readonly #side: Side;
  readonly #ram: Bone;
  readonly #lamps: readonly Bone[];
  readonly #cubes: readonly Bone[];

  constructor(pieces: Pieces, plan: Plan, side: Side) {
    this.#plan = plan;
    this.#side = side;
    this.#ram = pieces.add((ram) => {
      const block = createBox(width - 0.3, 0.62, depth - 0.2, 0.05);
      addPart(ram, block, cel(palette.slate));
      const rod = createCylinder(0.2, 0.2, 2.2, 18);
      addPart(ram, rod, cel(palette.steel), [0, 1.3, 0]);
      const lip = createBox(width - 0.22, 0.12, depth - 0.12, 0.03);
      addPart(ram, lip, cel(palette.acid), [0, -0.27, 0]);
    });
    this.#lamps = Array.from({ length: plan.target }, () =>
      pieces.add((lamp) => {
        const shape = createPanel(0.52, (scale.height / plan.target) * 0.68);
        addDecal(lamp, shape, flat(palette.acid));
      }),
    );
    this.#cubes = Array.from({ length: mostCubes }, (_, index) =>
      pieces.add((cube) => buildCube(cube, index)),
    );
  }

  /** @returns whether the ram has just come down. */
  show({ pressed, made, age }: PressState): boolean {
    const middleX = this.#side * findMiddle(this.#plan);
    const since = age - throwSteps;
    // The lamp and the cube come with the bang, and not before.
    const isWaiting = since < slamSteps;
    this.#lamps.forEach((lamp, index) => {
      if (index >= pressed - (isWaiting ? 1 : 0)) return hidePiece(lamp);
      const y = lampY(index, this.#plan.target);
      lamp.position.set(middleX, y, scale.z + 0.05);
      lamp.scale.setScalar(1);
    });
    this.#cubes.forEach((cube, index) => {
      if (index >= made) return hidePiece(cube);
      const isLatest = index === made - 1;
      this.#placeCube(cube, index, isLatest ? since - slamSteps : Infinity);
    });
    const { high, low } = ramHeights;
    const down = MathUtils.clamp(since / slamSteps, 0, 1) ** 2;
    const back = MathUtils.clamp((since - slamSteps - 5) / riseSteps, 0, 1);
    const y = MathUtils.lerp(high, low, down * (1 - back));
    this.#ram.position.set(middleX, y, 0);
    return since >= slamSteps && since < slamSteps + 2;
  }

  /** Out of the press, in a bow, and onto the pile in front of it. */
  #placeCube(cube: Bone, index: number, age: number): void {
    if (age < 0) return hidePiece(cube);
    const share = Math.min(1, age / jumpSteps);
    const column = index % rowLength;
    const level = Math.floor(index / rowLength);
    const middleX = findMiddle(this.#plan);
    const x = middleX + 0.85 - column * 0.8 + (level % 2) * 0.12;
    const end = { y: 0.36 + level * 0.72, z: depth / 2 + 1.35 };
    cube.position.set(
      this.#side * MathUtils.lerp(middleX, x, share),
      MathUtils.lerp(troughHeight + 0.5, end.y, share) +
        6 * share * (1 - share),
      MathUtils.lerp(0.4, end.z, share),
    );
    const turn = index * 0.4 - 0.3;
    cube.rotation.set((1 - share) * 6, turn, (1 - share) * 4);
    cube.scale.setScalar(1);
  }
}

/** What is left of three pieces of scrap. */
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
