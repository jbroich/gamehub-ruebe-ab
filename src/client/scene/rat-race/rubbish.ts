import { type Bone, MathUtils } from "three";
import {
  backyard,
  type Rubbish,
  type RubbishKind,
} from "../../../shared/minigames/backyard.ts";
import type { Yard } from "../../../shared/minigames/rat-race.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, layDown, type Thing } from "../ink/parts.ts";
import type { Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBlock,
  createBox,
  createCylinder,
  createDisc,
  createPanel,
  createRing,
  createSlab,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { Pool } from "./pool.ts";

/** Where all bins end up that somebody ran into: in front of the wall. */
const wreckDistance = 0.95;
const { max, min, sin, PI } = Math;

/** Everything the rules know about, exactly as large as they say. */
export class RubbishShow {
  readonly #pools: readonly {
    readonly kind: RubbishKind;
    readonly pool: Pool<Rubbish>;
  }[];
  readonly #halfDepth: number;

  constructor(pieces: Pieces, { rubbish, halfDepth }: Yard) {
    this.#halfDepth = halfDepth;
    this.#pools = (["BIN", "SACK", "FENCE"] as const).map((kind) => ({
      kind,
      pool: new Pool(
        rubbish.filter((thing) => thing.kind === kind),
        (number) => pieces.add((piece) => builders[kind](piece, number)),
      ),
    }));
  }

  /**
   * @param focus Where the camera looks.
   * @param secondsGone Since when something is broken, or nothing if it is not.
   */
  show(
    focus: number,
    secondsGone: (thing: Rubbish) => number | undefined,
  ): void {
    for (const { kind, pool } of this.#pools) {
      pool.show(focus, (piece, thing) => {
        piece.position.set(thing.x, 0, thing.z);
        // Nobody puts their rubbish down in a straight line.
        const turn = kind === "FENCE" ? 0 : ((thing.id * 37) % 11) * 0.02 - 0.1;
        piece.rotation.set(0, turn, 0);
        const seconds = secondsGone(thing);
        if (seconds === undefined) return;
        if (kind === "SACK") burst(piece, seconds);
        else if (kind === "FENCE") topple(piece, seconds);
        else flyAway(piece, thing, seconds, this.#halfDepth);
      });
    }
  }
}

/** Nothing but a skin is left of it. */
function burst(sack: Bone, seconds: number): void {
  const share = min(1, seconds / 0.13);
  sack.scale.set(1 + 0.3 * share, 1 - 0.84 * share, 1 + 0.2 * share);
}

/** Flat on the ground, in the direction in which everybody runs. */
function topple(fence: Bone, seconds: number): void {
  const share = min(1, seconds / 0.2);
  const rattle = 0.13 * max(0, sin(min(1, (seconds - 0.2) / 0.16) * PI));
  fence.rotation.z = -PI / 2 + (PI / 2) * (1 - share * share) + rattle;
  fence.position.y = 0.09 * share;
}

/** Over everybody's heads, until the wall stops it. */
function flyAway(
  bin: Bone,
  { x, z, halfDepth, height }: Rubbish,
  seconds: number,
  yardDepth: number,
): void {
  const goal = -yardDepth - wreckDistance;
  const flight = 0.5 + 0.045 * (z - goal);
  const share = min(1, seconds / flight);
  const bounce = MathUtils.clamp((seconds - flight) / 0.22, 0, 1);
  // It comes to rest on its side, after one full turn.
  const angle = -share * 2.5 * PI;
  const arc = 4 * share * (1 - share) * 3.2;
  const middle = MathUtils.lerp(height / 2, halfDepth, share);
  bin.rotation.set(angle, bin.rotation.y * (1 - share), 0);
  bin.position.set(
    x + 1.5 * share,
    middle + arc + 0.35 * sin(bounce * PI) - (height / 2) * Math.cos(angle),
    MathUtils.lerp(z, goal, share) - (height / 2) * sin(angle),
  );
}

const builders: Record<RubbishKind, (piece: Thing, number: number) => void> = {
  BIN: buildBin,
  SACK: buildSacks,
  FENCE: buildFence,
};

const binColors = [
  ["#2f7f55", "#235f41"],
  ["#2f7f92", "#1f5a6c"],
  ["#8c3a28", "#6a2a1e"],
] as const;
const binSize = { width: 1.1, depth: 1.44, height: 1.55 } as const;

/** A container on wheels, higher than any rat jumps. */
function buildBin(bin: Thing, number: number): void {
  const random = createRandom(number * 97 + 11);
  const [color, dark] = binColors[number % binColors.length] ?? binColors[0];
  const { width, depth, height } = binSize;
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
        -end * 0.06;
    }
  }
  const front = createBox(width * 0.78, 0.1, 0.06, 0.02);
  addPart(bin, front, cel(dark), [0, height * 0.66, depth / 2]);
  const rim = createBox(width + 0.08, 0.12, depth + 0.04, 0.03);
  addPart(bin, rim, cel(dark), [0, height - 0.17, 0]);
  // Never quite closed, because it never is empty.
  const lid = createBox(width + 0.04, 0.08, depth, 0.03);
  const cover = addPart(bin, lid, cel(color), [0.02, height - 0.02, -0.02]);
  cover.rotation.x = random.between(-0.02, 0.12);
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
      const place = [x * width * 0.34, 0.1, z * depth * 0.4] as const;
      addPart(bin, wheel, cel(palette.rubber), place).rotation.x = PI / 2;
    }
  }
  const label = createPanel(0.4, 0.34);
  addDecal(bin, label, flat(palette.bone), [
    0.02,
    height * 0.4,
    depth / 2 - 0.03,
  ]);
  const skull = createDisc(0.095, 8);
  addDecal(bin, skull, flat(palette.ink), [
    0.02,
    height * 0.42,
    depth / 2 - 0.02,
  ]);
  const jaw = createPanel(0.09, 0.09);
  addDecal(bin, jaw, flat(palette.ink), [
    0.02,
    height * 0.35,
    depth / 2 - 0.02,
  ]);
}

/** What shines through the thin plastic. */
const contents = [palette.rust, palette.steel, palette.leaf, palette.blue];

/** Yellow sacks, full, soft and leaking. Low enough to jump over. */
function buildSacks(sacks: Thing, number: number): void {
  const random = createRandom(number * 131 + 5);
  for (const [index, z] of [-0.44, 0.01, 0.43].entries()) {
    const radius = random.between(0.3, 0.33);
    const color = cel(index === 1 ? "#ffdc3a" : palette.acid);
    const x = random.between(-0.05, 0.05);
    const place = [x, 0.225, z] as const;
    const sack = addPart(sacks, createBall(radius, 14, 10), color, place);
    sack.scale.set(0.4 / radius, 0.46 / (2 * radius), 0.86);
    const knot = createCylinder(0.1, 0.035, 0.12, 8);
    addPart(sacks, knot, color, [x, 0.5, z]).rotation.z = random.between(
      -0.4,
      0.4,
    );
    const tie = createRing(0.05, 0.018, 5, 10);
    layDown(addPart(sacks, tie, cel(palette.rust), [x, 0.46, z]));
    for (let piece = 0; piece < 2; piece++) {
      const tin = createPanel(0.12, 0.09);
      const shown = contents[(index + piece + number) % contents.length] ?? "";
      const spot = addDecal(sacks, tin, flat(shown), [
        x + (piece - 0.5) * 0.26,
        0.33,
        z + radius * 0.72,
      ]);
      spot.rotation.set(-0.75, 0, random.between(-0.6, 0.6));
    }
  }
}

/** Old pallets that somebody put across the yard, on purpose. */
function buildFence(fence: Thing, number: number): void {
  const [height, depth] = [0.5, backyard.laneDepth];
  const boardCount = 5;
  const distance = depth / boardCount;
  for (let board = 0; board < boardCount; board++) {
    const z = -depth / 2 + (board + 0.5) * distance;
    const cut = (((board + number) * 7) % 5) * 0.02;
    const plank = createBlock(0.05, height - cut, distance * 0.74);
    const color = (board + number) % 4 ? palette.plank : palette.darkPlank;
    const part = addPart(fence, plank, cel(color), [
      -0.07,
      (height - cut) / 2,
      z,
    ]);
    part.rotation.x = ((board % 3) - 1) * 0.02;
  }
  const rail = createBlock(0.1, 0.09, depth - 0.04);
  addPart(fence, rail, cel(palette.oldWood), [0, height * 0.35, 0]);
  // Yellow on top, like everything that a rat gets over.
  const stripes = 6;
  for (let mark = 0; mark < stripes; mark++) {
    const z = -depth / 2 + (mark + 0.5) * (depth / stripes);
    const color = mark % 3 === 2 ? palette.ink : palette.acid;
    const strip = createBlock(0.2, 0.12, depth / stripes - 0.01);
    addPart(fence, strip, cel(color), [0, height - 0.05, z]);
  }
}
