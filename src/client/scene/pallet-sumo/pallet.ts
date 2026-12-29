import { type Bone, type Object3D } from "three";
import {
  type Pallet,
  palletSumo,
  type PalletBreak,
} from "../../../shared/minigames/pallet-sumo.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  addThing,
  layDown,
  type Thing,
} from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBlock,
  createCutout,
  createCylinder,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { palletHeight, waterY } from "./measures.ts";

const { plankCount, plankWidth, halfLength, stumpHalfLength } = palletSumo;
const middlePlank = (plankCount - 1) / 2;
const plankColors = [palette.plank, palette.palePlank, "#b98242"] as const;

const gravity = 14;
/** A plank that gives way hangs on its last nails for a moment. */
const hangSeconds = 0.1;
/** Then it drifts away, until it has soaked up enough water. */
const floatSeconds = 6;

/** A part of the pallet that breaks off as a whole. */
interface Segment {
  readonly joint: Bone;
  /** Where the pallet had it. */
  readonly x: number;
  /** Which side it is on, and how many others there have to go first. */
  readonly side: PalletBreak["side"] | undefined;
  readonly order: number;
}

/** Where something hits the water, for whoever draws the splash. */
export type ReportSplash = (x: number, z: number, size: number) => void;

/** The pallet, whose planks shake, break off and swim away. */
export class PalletScenery {
  readonly #segments: readonly Segment[];
  readonly #signs: readonly Bone[];
  readonly #sunk = new Set<Segment>();
  /** New ones, on their way to where the old ones were. */
  readonly #returning = new Set<Segment>();

  constructor(pieces: Pieces) {
    this.#segments = Array.from({ length: plankCount }, (_, plank) =>
      createSegments(pieces, plank),
    ).flat();
    // Never more than two planks shake at once.
    this.#signs = Array.from({ length: 2 }, () => pieces.add(buildSign));
  }

  show(
    pallet: Pallet,
    step: number,
    isCalm: boolean,
    reportSplash: ReportSplash,
  ): void {
    const shaking: { segment: Segment; urgency: number }[] = [];
    const breaks = pallet.breaksOf(step);
    // Between two rounds, it still looks like it did at the end of the last one.
    const interval = pallet.findInterval(step);
    const isRepaired =
      interval !== undefined &&
      !interval.isLast &&
      interval.stepsPast >= palletSumo.repairSteps;
    for (const segment of this.#segments) {
      const broken = findBreak(breaks, segment);
      const age = broken ? (step - broken.step) / stepsPerSecond : -Infinity;
      if (age < 0) {
        const urgency = broken
          ? Math.min(1, 1 + (age * stepsPerSecond) / palletSumo.announcedSteps)
          : 0;
        placeSegment(segment, urgency, step, isCalm);
        if (this.#sunk.delete(segment) && isRepaired) {
          this.#returning.add(segment);
        }
        if (this.#returning.has(segment)) {
          const { stepsPast = Infinity } = interval ?? {};
          const seconds = (stepsPast - palletSumo.repairSteps) / stepsPerSecond;
          if (!returnSegment(segment, seconds)) this.#returning.delete(segment);
        }
        if (urgency > 0) shaking.push({ segment, urgency });
        continue;
      }
      if (dropSegment(segment, age) && !this.#sunk.has(segment)) {
        this.#sunk.add(segment);
        // Whoever opens the page later does not see everything fall once more.
        const { x, z } = segment.joint.position;
        if (age < 1) reportSplash(x, z, 0.8);
      }
    }
    this.#signs.forEach((sign, index) => {
      const next = shaking[index];
      if (next) placeSign(sign, next.segment, next.urgency, step, isCalm);
      else hidePiece(sign);
    });
  }
}

/** The breaks of a side in their order belong to its planks from outside in. */
function findBreak(
  breaks: readonly PalletBreak[],
  { side, order }: Segment,
): PalletBreak | undefined {
  if (!side) return undefined;
  return breaks.filter((broken) => broken.side === side)[order];
}

/** Until a new plank lies where the old one was. */
const returnSeconds = 0.4;

/**
 * Comes up from below, the inner ones first.
 * @returns whether it is still on its way.
 */
function returnSegment(segment: Segment, seconds: number): boolean {
  const { joint, order } = segment;
  const delay = isEnd(segment) ? 0 : 0.05 * (middlePlank - 1 - order);
  const share = Math.min(1, Math.max(0, (seconds - delay) / returnSeconds));
  // A bit too far, and back.
  const height = Math.sin(share * Math.PI * 0.5) ** 0.5;
  const swing = 0.12 * Math.sin(share * Math.PI);
  joint.position.y += (waterY - 0.4) * (1 - height) + swing;
  joint.scale.setScalar(share > 0 ? 1 : 0);
  return share < 1;
}

function directionOf({ side }: Segment): number {
  return side === "LEFT" ? -1 : 1;
}

function isEnd({ side }: Segment): boolean {
  return side === "BACK" || side === "FRONT";
}

function placeSegment(
  segment: Segment,
  urgency: number,
  step: number,
  isCalm: boolean,
): void {
  const { joint, x } = segment;
  const shake = isCalm ? 0 : urgency * Math.sin(step * 2.9 + x);
  const jolt = isCalm ? 0 : urgency * Math.sin(step * 4.1 + 2 * x);
  joint.scale.setScalar(1);
  // It gives way a little, so that everybody sees which one is meant.
  joint.position.set(x + shake * 0.03, -0.1 * urgency ** 2, jolt * 0.03);
  if (isEnd(segment)) {
    const front = segment.side === "FRONT" ? 1 : -1;
    joint.rotation.set(front * 0.05 * urgency, 0, shake * 0.03);
  } else {
    const turn = -directionOf(segment) * 0.09 * urgency ** 2;
    joint.rotation.set(jolt * 0.012, 0, turn + shake * 0.02);
  }
}

/** Returns whether it has reached the water. */
function dropSegment(segment: Segment, age: number): boolean {
  const { joint, x } = segment;
  const falling = Math.max(0, age - hangSeconds);
  const depth = -waterY + 0.05;
  const fallSeconds = Math.sqrt((2 * depth) / gravity);
  const share = Math.min(1, falling / fallSeconds);
  const floating = Math.max(0, falling - fallSeconds);
  const tilt = Math.sin(Math.PI * share) * 0.5 + Math.min(1, share) * 0.12;
  const bob = Math.sin(floating * 2.6) * 0.09 * Math.exp(-floating * 0.3);
  const y = -depth * share ** 2 + bob;
  const drift = 0.5 * share + floating * 0.34;
  const sinking = Math.max(0, floating - floatSeconds + 1);
  if (sinking > 1) hidePiece(joint);
  else joint.scale.setScalar(1);
  if (isEnd(segment)) {
    const front = segment.side === "FRONT" ? 1 : -1;
    joint.position.set(x, y - sinking, front * drift);
    joint.rotation.set(front * tilt, 0, bob);
  } else {
    const direction = directionOf(segment);
    joint.position.set(x + direction * drift, y - sinking, 0);
    joint.rotation.set(
      bob * 0.6,
      direction * floating * 0.06,
      -direction * tilt,
    );
  }
  return share === 1;
}

function createSegments(pieces: Pieces, plank: number): Segment[] {
  const x = (plank - middlePlank) * plankWidth;
  if (plank !== middlePlank) {
    const isLeft = plank < middlePlank;
    return [
      {
        joint: pieces.add((piece) =>
          buildPlank(piece, plank, -halfLength, halfLength),
        ),
        x,
        side: isLeft ? "LEFT" : "RIGHT",
        order: isLeft ? plank : plankCount - 1 - plank,
      },
    ];
  }
  // The pile holds the middle, but not the ends.
  const ends = [
    ["BACK", -halfLength, -stumpHalfLength],
    [undefined, -stumpHalfLength, stumpHalfLength],
    ["FRONT", stumpHalfLength, halfLength],
  ] as const;
  return ends.map(([side, back, front]) => ({
    joint: pieces.add((piece) => buildPlank(piece, plank, back, front)),
    x,
    side,
    order: 0,
  }));
}

const boardHeight = 0.1;
const beamHeight = 0.09;
const blockHeight = palletHeight - 2 * beamHeight - boardHeight;

/** A slice of a pallet: boards, beams across below them, and blocks. */
function buildPlank(
  piece: Thing,
  plank: number,
  back: number,
  front: number,
): void {
  const { between } = createRandom(31 + plank * 7 + Math.round(back * 10));
  const length = front - back;
  const middle = (back + front) / 2;
  for (const side of [-1, 1]) {
    const width = plankWidth / 2 - 0.045;
    const color = plankColors[(plank * 2 + (side > 0 ? 1 : 0)) % 3] ?? "";
    const board = createBlock(width, boardHeight, length);
    const x = (side * plankWidth) / 4;
    addPart(piece, board, cel(color), [x, -boardHeight / 2, middle]);
    // Grain, so that nobody takes it for plastic.
    for (let line = 0; line < 3; line++) {
      const reach = Math.min(length * 0.4, between(0.3, 0.9));
      const z = middle + between(-0.5, 0.5) * (length - reach);
      const stroke = createCutout(strokeOf(between(0.018, 0.03), reach));
      const paint = flat("#8a5a2a", { isPulledForward: true });
      const place = [x + between(-0.12, 0.12), 0.003, z] as const;
      layDown(addDecal(piece, stroke, paint, place));
    }
  }
  for (const z of [-halfLength + 0.3, 0, halfLength - 0.3]) {
    if (z < back || z > front) continue;
    const depth = Math.min(0.55, length);
    const beam = createBlock(plankWidth - 0.01, beamHeight, depth);
    const upper = -boardHeight - beamHeight / 2;
    addPart(piece, beam, cel(palette.darkPlank), [0, upper, z]);
    const lower = -palletHeight + beamHeight / 2;
    addPart(piece, beam, cel(palette.darkPlank), [0, lower, z]);
    if (plank % 4 === 0) {
      const block = createBlock(plankWidth * 0.82, blockHeight, depth);
      const y = -boardHeight - beamHeight - blockHeight / 2;
      addPart(piece, block, cel(palette.plank), [0, y, z]);
    }
    for (const side of [-1, 1]) {
      const nail = createCylinder(0.035, 0.035, 0.02, 8);
      const x = (side * plankWidth) / 4;
      addPart(piece, nail, cel(palette.iron), [x, 0.005, z]);
    }
  }
}

function strokeOf(width: number, length: number): FlatPoint[] {
  return [
    [0, -length / 2],
    [width, 0],
    [0, length / 2],
    [-width, 0],
  ];
}

/** A crack along the inner side, and a warning at the end that faces everybody. */
function buildSign(sign: Thing): void {
  const crack: FlatPoint[] = [];
  const back: FlatPoint[] = [];
  const teeth = 11;
  for (let tooth = 0; tooth <= teeth; tooth++) {
    const y = -halfLength + (tooth / teeth) * 2 * halfLength;
    const x = tooth % 2 ? 0.09 : -0.09;
    const width = tooth === 0 || tooth === teeth ? 0.01 : 0.05;
    crack.push([x - width, y]);
    back.unshift([x + width, y]);
  }
  const ink = flat(palette.ink, { isPulledForward: true });
  layDown(
    addDecal(sign, createCutout([...crack, ...back]), ink, [0, 0.012, 0]),
  );
  const plate = addThing(sign, [0, -0.28, halfLength + 0.06]);
  const outline: FlatPoint[] = [
    [0, 0.44],
    [0.47, -0.36],
    [-0.47, -0.36],
  ];
  const scaled = (scale: number) =>
    createCutout(outline.map(([x, y]) => [x * scale, y * scale] as const));
  addPart(plate, scaled(1), flat(palette.ink));
  addPart(plate, scaled(0.8), flat(palette.acid), [0, -0.01, 0.012]);
  const mark = flat(palette.ink);
  const stroke: FlatPoint[] = [
    [-0.05, 0.16],
    [0.05, 0.16],
    [0.03, -0.09],
    [-0.03, -0.09],
  ];
  addDecal(plate, createCutout(stroke), mark, [0, 0, 0.024]);
  const dot: FlatPoint[] = [
    [-0.045, -0.14],
    [0.045, -0.14],
    [0.045, -0.22],
    [-0.045, -0.22],
  ];
  addDecal(plate, createCutout(dot), mark, [0, 0, 0.024]);
}

function placeSign(
  sign: Bone,
  segment: Segment,
  urgency: number,
  step: number,
  isCalm: boolean,
): void {
  const inner = isEnd(segment) ? 0 : (-directionOf(segment) * plankWidth) / 2;
  const pulse = isCalm ? 0 : Math.max(0, Math.sin(step * 0.75)) * 0.12;
  sign.position.set(segment.x + inner * 0.1, segment.joint.position.y, 0);
  sign.rotation.copy(segment.joint.rotation);
  const size = 0.75 + 0.1 * urgency + pulse;
  sign.scale.set(size, size, 1);
}

/** What the pallet lies on: a bundle of old piles in the middle of the basin. */
export function buildPile(basin: Object3D): void {
  const pile = addThing(basin, [0, 0, 0]);
  const top = -palletHeight;
  const length = top - waterY + 1;
  for (const [x, z, radius, color] of [
    [-0.34, 0.2, 0.36, "#5a3a24"],
    [0.36, 0.16, 0.35, "#6b4529"],
    [0, -0.32, 0.38, "#4d3220"],
  ] as const) {
    const trunk = createCylinder(radius, radius * 1.08, length, 18);
    addPart(pile, trunk, cel(color), [x, top - length / 2, z]);
  }
  for (const y of [top - 0.34, top - 1.15]) {
    const band = createCylinder(0.78, 0.78, 0.16, 24);
    addPart(pile, band, cel(palette.iron), [0, y, 0]);
  }
  // Where the water usually is.
  const weed = createCylinder(0.8, 0.83, 0.3, 24);
  addPart(pile, weed, cel("#3d5a2c"), [0, waterY + 0.12, 0]);
}
