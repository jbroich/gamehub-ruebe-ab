import { type Bone, MathUtils } from "three";
import {
  findRidden,
  findTilt,
  type Jar,
  type Slice,
} from "../../../shared/minigames/pickle-jar.ts";
import type { Pawn } from "../../../shared/movement.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, layDown, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createCutout,
  createCylinder,
  createDisc,
  createRing,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { rindWidth, sliceThickness } from "./measures.ts";

/** How far a slice tilts at most, as an angle. */
const steepest = 0.2;
/** How deep a slice lies that went down. It can still be seen from above. */
const divingDepth = 0.62;
/** From this soak on, a slice looks as limp as it is. */
const limpFrom = 0.55;
const seedCount = 9;

interface Look {
  readonly flesh: string;
  readonly core: string;
  readonly seed: string;
  readonly rind: string;
  readonly wart: string;
}

const fresh: Look = {
  flesh: "#d3e48e",
  core: "#b4cf62",
  seed: "#f3efc0",
  rind: "#3f7a2c",
  wart: "#5c9a38",
};
const limp: Look = {
  flesh: "#b3ab52",
  core: "#968c36",
  seed: "#d8cf8c",
  rind: "#4a5a22",
  wart: "#6a7430",
};

interface Joints {
  readonly fresh: Bone;
  readonly limp: Bone;
  readonly foam: Bone;
  readonly cracks: Bone;
  tiltX: number;
  tiltZ: number;
  depth: number;
}

/** Everything that floats in the jar and carries somebody, for a while. */
export class Slices {
  readonly #slices: readonly Joints[];

  constructor(pieces: Pieces, radii: readonly number[]) {
    this.#slices = radii.map((radius, index) => ({
      fresh: pieces.add((piece) => buildSlice(piece, radius, fresh, index)),
      limp: pieces.add((piece) => buildSlice(piece, radius, limp, index)),
      foam: pieces.add((piece) => buildFoam(piece, radius)),
      cracks: pieces.add((piece) => buildCracks(piece, radius, index)),
      tiltX: 0,
      tiltZ: 0,
      depth: 0,
    }));
  }

  show(
    jar: Jar,
    { pawns, step }: { pawns: readonly Pawn[]; step: number },
    seconds: number,
    isCalm: boolean,
  ): void {
    const slices = jar.slicesAt(step);
    const ridden = pawns.map((pawn) => findRidden(pawn, slices)?.index);
    slices.forEach((slice, index) => {
      const joints = this.#slices[index];
      if (!joints) return;
      const riders = pawns.filter((_, position) => ridden[position] === index);
      moveSlice(joints, slice, riders, { step, seconds, isCalm });
    });
  }
}

function moveSlice(
  joints: Joints,
  slice: Slice,
  riders: readonly Pawn[],
  { step, seconds, isCalm }: { step: number; seconds: number; isCalm: boolean },
): void {
  const { x, z, height, soak, softness, isUnder, isGone, index } = slice;
  const tilt = findTilt(slice, riders);
  // The rules only know how high the middle is, so nobody ever sees a boot in
  // the rind: a tilt is small as long as somebody stands there.
  const share = seconds === 0 ? 1 : 1 - Math.exp(-9 * seconds);
  joints.tiltX += (tilt.x - joints.tiltX) * share;
  joints.tiltZ += (tilt.z - joints.tiltZ) * share;
  const goalDepth = isGone ? 3.2 : isUnder ? divingDepth : 0;
  joints.depth +=
    (goalDepth - joints.depth) *
    (seconds === 0 ? 1 : 1 - Math.exp(-(isGone ? 2.2 : 7) * seconds));
  const beat = isCalm ? 0 : step / 30;
  const rocking = 0.03 * Math.sin(beat * 2.1 + index * 1.7);
  const shaking = isCalm ? 0 : softness * 0.05 * Math.sin(step * 2.3 + index);
  const isLimp = soak > limpFrom || softness > 0.3 || isUnder;
  const [shown, hidden] = isLimp
    ? [joints.limp, joints.fresh]
    : [joints.fresh, joints.limp];
  hidePiece(hidden);
  const y = isUnder ? -joints.depth : height;
  shown.position.set(x + shaking, y, z);
  shown.rotation.set(
    joints.tiltZ * steepest + rocking,
    index * 1.3 + beat * 0.12 * (index % 2 ? 1 : -1),
    -joints.tiltX * steepest + rocking,
    "ZXY",
  );
  if (isGone && joints.depth > 2.6) hidePiece(shown);
  else shown.scale.setScalar(isGone ? 1 - 0.2 * joints.depth : 1);

  joints.cracks.position.copy(shown.position);
  joints.cracks.rotation.copy(shown.rotation);
  if (softness > 0 && !isUnder) {
    joints.cracks.scale.set(1, 1, 1);
    joints.cracks.scale.multiplyScalar(MathUtils.clamp(softness * 3, 0.3, 1));
  } else hidePiece(joints.cracks);

  joints.foam.position.set(x, 0.015, z);
  // Whoever looks at a slice below the surface sees where it comes up again.
  const isGoingUp = isUnder && !isGone;
  const pulse = isCalm ? 0 : 0.05 * Math.sin(beat * 5 + index);
  if (isGone) hidePiece(joints.foam);
  else joints.foam.scale.setScalar((isGoingUp ? 0.72 : 1) + pulse);
}

function buildSlice(
  piece: Thing,
  radius: number,
  look: Look,
  seed: number,
): void {
  const { between } = createRandom(101 + seed);
  const outer = radius + rindWidth;
  const rind = createCylinder(outer, outer * 0.97, sliceThickness, 30);
  addPart(piece, rind, cel(look.rind), [0, -sliceThickness / 2 - 0.01, 0]);
  for (let wart = 0; wart < 11; wart++) {
    const angle = ((wart + between(-0.2, 0.2)) / 11) * 2 * Math.PI;
    addPart(piece, createBall(0.07, 8, 6), cel(look.wart), [
      Math.cos(angle) * outer,
      -sliceThickness * between(0.3, 0.75),
      Math.sin(angle) * outer,
    ]);
  }
  const flesh = createCylinder(radius, radius, 0.03, 30);
  addPart(piece, flesh, cel(look.flesh), [0, -0.005, 0]);
  const pulled = { isPulledForward: true };
  const core = createCutout(createClover(radius * 0.68));
  layDown(addDecal(piece, core, cel(look.core, pulled), [0, 0.014, 0]));
  for (let number = 0; number < seedCount; number++) {
    const angle = ((number + 0.5) / seedCount) * 2 * Math.PI;
    const reach = radius * (number % 3 === 1 ? 0.52 : 0.4);
    const shape = createCutout(createDrop(radius * 0.15));
    const decal = addDecal(piece, shape, flat(look.seed, pulled), [
      Math.cos(angle) * reach,
      0.02,
      Math.sin(angle) * reach,
    ]);
    layDown(decal);
    decal.rotation.z = -angle - Math.PI / 2;
  }
}

/** The part with the seeds has three lobes, like in every cucumber. */
function createClover(radius: number): FlatPoint[] {
  const corners = 36;
  return Array.from({ length: corners }, (_, corner) => {
    const angle = (corner / corners) * 2 * Math.PI;
    const reach = radius * (0.88 + 0.12 * Math.cos(3 * angle));
    return [Math.cos(angle) * reach, Math.sin(angle) * reach] as const;
  });
}

function createDrop(length: number): FlatPoint[] {
  return [
    [0, length],
    [length * 0.36, length * 0.1],
    [length * 0.4, -length * 0.4],
    [0, -length * 0.8],
    [-length * 0.4, -length * 0.4],
    [-length * 0.36, length * 0.1],
  ];
}

/** Where the vinegar meets the rind. */
function buildFoam(piece: Thing, radius: number): void {
  const ring = createRing(radius + rindWidth + 0.08, 0.05, 4, 30);
  const paint = flat("#e9dfa0", { isPulledForward: true });
  layDown(addDecal(piece, ring, paint)).scale.z = 0.1;
}

/** From its middle to the rind, so that everybody sees which one is next. */
function buildCracks(piece: Thing, radius: number, seed: number): void {
  const { between } = createRandom(55 + seed);
  const ink = flat(palette.ink, { isPulledForward: true });
  for (let crack = 0; crack < 5; crack++) {
    const angle = ((crack + between(-0.2, 0.2)) / 5) * 2 * Math.PI;
    const points = 5;
    const left: FlatPoint[] = [];
    const right: FlatPoint[] = [];
    for (let point = 0; point <= points; point++) {
      const reach = (point / points) * (radius + 0.05);
      const aside = point % 2 ? 0.1 : -0.08;
      const width = 0.018 + 0.04 * (point / points);
      left.push([reach, aside - width]);
      right.unshift([reach, aside + width]);
    }
    const decal = addDecal(
      piece,
      createCutout([...left, ...right]),
      ink,
      [0, 0.03, 0],
    );
    layDown(decal);
    decal.rotation.z = angle;
  }
  const middle = createDisc(0.1, 7);
  layDown(addDecal(piece, middle, ink, [0, 0.03, 0]));
}
