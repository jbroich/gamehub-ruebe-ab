import { type Bone, MathUtils } from "three";
import type {
  ObstacleKind,
  SewerObstacle,
} from "../../../shared/minigames/sewer.ts";
import { createHazardStripes } from "../district/props.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, type Position, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBlock,
  createCone,
  createCutout,
  createCylinder,
  createPanel,
  createRing,
  type FlatPoint,
} from "../shapes/geometries.ts";
import type { Course } from "./course.ts";
import { ledge, waterY } from "./measures.ts";
import { addRat } from "./rats.ts";

/** More of a kind are never in sight at the same time. */
const mostOfAKind: Record<ObstacleKind, number> = {
  PIPE: 5,
  BEAM: 5,
  FATBERG: 12,
  RATS: 5,
};
const kinds = Object.keys(mostOfAKind) as ObstacleKind[];
/** So long after the end, whatever is still on its way takes to disappear. */
const clearSeconds = 0.7;
/**
 * Behind the last row, everything goes under. Otherwise, a pipe that passes the
 * camera would hide everybody.
 */
const [passedZ, sunkZ] = [2.2, 5];

/** Everything that comes along in the canal. */
export class Obstacles {
  readonly #pools: Record<ObstacleKind, readonly Bone[]>;

  constructor(pieces: Pieces, halfWidth: number) {
    const createPool = (kind: ObstacleKind, build: (piece: Thing) => void) =>
      Array.from({ length: mostOfAKind[kind] }, () => pieces.add(build));
    this.#pools = {
      PIPE: createPool("PIPE", (piece) => buildPipe(piece, halfWidth)),
      BEAM: createPool("BEAM", (piece) => buildBeam(piece, halfWidth)),
      FATBERG: createPool("FATBERG", buildFatberg),
      RATS: createPool("RATS", buildRats),
    };
  }

  /**
   * @param secondsSinceEnd Whoever has won must not be bothered any longer, so
   * everything makes way.
   */
  show(
    obstacles: readonly SewerObstacle[],
    course: Course,
    step: number,
    secondsSinceEnd: number,
  ): void {
    const used: Record<ObstacleKind, number> = {
      PIPE: 0,
      BEAM: 0,
      FATBERG: 0,
      RATS: 0,
    };
    const isCleared = secondsSinceEnd > clearSeconds;
    for (const { id, kind, x, z } of isCleared ? [] : obstacles) {
      const joint = this.#pools[kind][used[kind]++];
      if (!joint) continue;
      const cleared = secondsSinceEnd * (kind === "PIPE" ? 7 : -4);
      const passed = MathUtils.smoothstep(z, passedZ, sunkZ) * 2.8;
      const swell = kind === "RATS" ? Math.sin(step * 0.3 + id) * 0.04 : 0;
      course.place(joint, x, cleared - passed + swell, -z);
      joint.scale.setScalar(1);
      if (kind === "RATS") joint.rotation.z = Math.sin(step * 0.21 + id) * 0.07;
      // No two of them look the same.
      if (kind === "FATBERG") joint.rotation.y += ((id % 3) - 1) * 0.5;
    }
    for (const kind of kinds) {
      this.#pools[kind].slice(used[kind]).forEach(hidePiece);
    }
  }
}

/**
 * A plate with an arrow, so that everybody knows from far away what to do.
 * @param direction Up at 1, down at -1.
 */
function addArrow(
  piece: Thing,
  [x, y, z]: Position,
  direction: number,
  size: number,
): void {
  const plate = createBlock(1.15 * size, size, 0.05);
  addPart(piece, plate, cel(palette.acid), [x, y, z]);
  const corners: FlatPoint[] = [
    [-0.12, -0.34],
    [0.12, -0.34],
    [0.12, 0.02],
    [0.34, 0.02],
    [0, 0.38],
    [-0.34, 0.02],
    [-0.12, 0.02],
  ];
  const arrow = createCutout(corners.map(([x, y]) => [x * size, y * size]));
  const paint = flat(palette.ink, { isPulledForward: true });
  const part = addDecal(piece, arrow, paint, [x, y, z + 0.035]);
  if (direction < 0) part.rotation.z = Math.PI;
}

/** Hangs so low that only whoever ducks gets through. */
function buildPipe(piece: Thing, halfWidth: number): void {
  const length = 2 * (halfWidth + ledge.width) + 0.6;
  const lay = (radius: number, y: number, z: number, paint: string) => {
    const pipe = createCylinder(radius, radius, length, 20);
    addPart(piece, pipe, cel(paint), [0, y, z]).rotation.z = Math.PI / 2;
  };
  const [radius, y] = [0.34, 1.5];
  lay(radius, y, 0, palette.rust);
  lay(0.2, 2.2, -0.05, palette.orange);
  for (let x = -halfWidth - 0.4; x <= halfWidth + 0.5; x += 1.5) {
    const flange = createCylinder(radius + 0.09, radius + 0.09, 0.18, 20);
    addPart(piece, flange, cel(palette.darkRust), [x, y, 0]).rotation.z =
      Math.PI / 2;
    const strut = createBlock(0.12, 0.7, 0.12);
    addPart(piece, strut, cel(palette.iron), [x, 1.9, 0]);
  }
  const signs = Math.round((2 * halfWidth) / 1.5);
  for (let sign = 0; sign < signs; sign += 1) {
    const x = (sign + 0.5) * 1.5 - halfWidth;
    if (sign % 2 === 0) addArrow(piece, [x + 0.1, 1.52, 0.48], -1, 0.62);
    else addSlimeDrops(piece, x);
  }
}

/** What leaks out has to hang lower than the pipe, or nobody would see it. */
function addSlimeDrops(piece: Thing, x: number): void {
  const slime = cel("#8fc02f");
  for (const [shift, long] of [
    [-0.25, 0.16],
    [0, 0.26],
    [0.2, 0.12],
  ] as const) {
    const drop = createCylinder(0.07, 0.05, 0.5 + long, 8);
    addPart(piece, drop, slime, [x + shift, 1.42 - long / 2, 0.32]);
  }
}

/** Lies across the canal, so low that a jump is enough. */
function buildBeam(piece: Thing, halfWidth: number): void {
  const width = 2 * halfWidth + 0.5;
  const height = 0.46;
  const beam = createBlock(width, height, 0.5);
  const y = waterY + height / 2 + 0.02;
  addPart(piece, beam, cel(palette.plank), [0, y, 0]);
  const stripes = createHazardStripes(
    width,
    0.26,
    Math.round((2 * halfWidth) / 0.5),
  );
  const front = createPanel(width, 0.26);
  addDecal(
    piece,
    front,
    cel("#ffffff", { drawing: stripes, isPulledForward: true }),
    [0, y, 0.255],
  );
  for (let x = -halfWidth + 0.75; x < halfWidth; x += 3) {
    addArrow(piece, [x, 0.72, 0.1], 1, 0.56);
    const stake = createBlock(0.09, 0.4, 0.09);
    addPart(piece, stake, cel(palette.darkPlank), [x, 0.5, 0]);
  }
  for (const side of [-1, 1]) {
    const rope = createRing(0.33, 0.06, 8, 16);
    addPart(piece, rope, cel(palette.bone), [
      side * (halfWidth - 0.4),
      y,
      0,
    ]).rotation.y = Math.PI / 2;
  }
}

/** What everybody above pours down the sink, once it has met its friends. */
function buildFatberg(piece: Thing): void {
  const lumps: readonly (readonly [
    x: number,
    y: number,
    z: number,
    radius: number,
    color: string,
  ])[] = [
    [0, 0.42, 0, 0.62, "#e3d49a"],
    [-0.28, 0.75, 0.1, 0.42, "#efe4b4"],
    [0.3, 0.82, -0.05, 0.42, "#d8c684"],
    [0.02, 1.22, 0, 0.44, "#e9dca6"],
    [-0.2, 1.6, 0.05, 0.27, "#efe4b4"],
    [0.18, 1.72, -0.02, 0.26, "#dccb8c"],
    [-0.38, 0.2, 0.3, 0.32, "#d8c684"],
    [0.4, 0.2, 0.28, 0.3, "#efe4b4"],
  ];
  for (const [x, y, z, radius, color] of lumps) {
    addPart(piece, createBall(radius, 16, 12), cel(color), [x, y, z]);
  }
  // A bit of everything that never should have gone down there.
  const fork = createCylinder(0.03, 0.03, 0.6, 6);
  addPart(piece, fork, cel(palette.steel), [0.42, 1.35, 0.25]).rotation.z =
    -0.7;
  const duck = createBall(0.17, 12, 10);
  addPart(piece, duck, cel(palette.acid), [-0.42, 1.18, 0.3]);
  addPart(
    piece,
    createBall(0.11, 10, 8),
    cel(palette.acid),
    [-0.42, 1.38, 0.36],
  );
  addPart(
    piece,
    createCone(0.05, 0.12, 6),
    cel(palette.orange),
    [-0.42, 1.37, 0.5],
  ).rotation.x = Math.PI / 2;
  const slime = cel("#8fc02f");
  addPart(piece, createCylinder(0.09, 0.06, 0.6, 8), slime, [0.12, 0.95, 0.42]);
  addPart(piece, createCylinder(0.07, 0.05, 0.4, 8), slime, [-0.1, 0.72, 0.52]);
}

/** Three of them on a plank. They were here first. */
function buildRats(piece: Thing): void {
  const plank = createBlock(1.2, 0.1, 0.6);
  addPart(piece, plank, cel(palette.palePlank), [0, 0.04, 0]);
  addPart(
    piece,
    createBlock(0.16, 0.12, 0.62),
    cel(palette.darkPlank),
    [-0.45, 0.04, 0],
  );
  addPart(
    piece,
    createBlock(0.16, 0.12, 0.62),
    cel(palette.darkPlank),
    [0.45, 0.04, 0],
  );
  for (const [x, z, size, turn] of [
    [-0.36, 0.05, 1, 0.3],
    [0.05, -0.08, 1.15, -0.1],
    [0.4, 0.08, 0.9, -0.4],
  ] as const) {
    addRat(piece, [x, 0.09, z], size, turn);
  }
}
