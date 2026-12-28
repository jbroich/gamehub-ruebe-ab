import { type Bone, MathUtils } from "three";
import { knife } from "../../minigames/onion-tears/onion-watch.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBlock,
  createCylinder,
  createRing,
  createSlab,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import {
  bladeDownY,
  bladeTopY,
  bladeZ,
  onionRadius,
  tableY,
} from "./measures.ts";

const { clamp, lerp } = MathUtils;

const mostSlices = 14;
/** A red one, because those are the worst. */
const peelColor = "#8c2f5c";
const fleshColor = "#f6eef0";
const { fallSteps, restSteps, riseSteps } = knife;
/** So long, a slice needs to fall over. */
const toppleSteps = 7;

/** What the onion has to go through. */
export interface GuillotineState {
  /** The one in which both are seen, because that is what counts. */
  readonly step: number;
  /** When it came down, and when it does next. */
  readonly cuts: readonly number[];
  /** How far the ring is closed, from 0 to 1. Missing if there is none. */
  readonly ring?: number | undefined;
}

/** The knife, the onion and what is left of it. */
export class Guillotine {
  readonly #blade: Bone;
  readonly #onion: Bone;
  readonly #ring: Bone;
  readonly #goal: Bone;
  readonly #slices: readonly {
    joint: Bone;
    x: number;
    z: number;
    turn: number;
  }[];

  constructor(pieces: Pieces) {
    this.#blade = pieces.add(buildBlade);
    this.#onion = pieces.add(buildOnion);
    this.#ring = pieces.add((ring) => buildRing(ring, palette.acid));
    this.#goal = pieces.add((ring) => buildRing(ring, palette.bone));
    const { between } = createRandom(13);
    this.#slices = Array.from({ length: mostSlices }, (_, index) => ({
      joint: pieces.add(buildSlice),
      x: (((index * 2) % 5) - 2) * 0.14 + between(-0.03, 0.03),
      z: 0.2 + (index % 3) * 0.09,
      turn: between(-0.5, 0.5),
    }));
  }

  show({ step, cuts, ring }: GuillotineState): void {
    this.#showRing(ring);
    const over = cuts.filter((cut) => cut <= step);
    const next = cuts.find((cut) => cut > step);
    const latest = over.at(-1);
    // It sinks together with the ring, and only the last bit is quick.
    const sunk = sinking * (ring ?? 0);
    const bladeY = Math.min(bladeTopY - sunk, findBladeY(step, latest, next));
    this.#blade.position.set(0, bladeY, bladeZ);
    const share = clamp(1 - over.length * 0.085, 0.24, 1);
    this.#onion.position.set(0, tableY + onionRadius, bladeZ - 0.03);
    this.#onion.scale.set(1, 1, share);
    this.#slices.forEach(({ joint, x, z, turn }, index) => {
      const cut = over[index];
      if (cut === undefined) return hidePiece(joint);
      // At first it stands at the knife, then it falls on its face.
      const fallen = clamp((step - cut) / toppleSteps, 0, 1);
      const eased = fallen * fallen;
      const size = 1 - index * 0.035;
      joint.scale.setScalar(size);
      joint.rotation.set(-1.42 * eased, 0, turn * eased);
      joint.position.set(
        x * eased,
        lerp(
          tableY + onionRadius,
          tableY + 0.045 + Math.floor(index / 3) * 0.05,
          eased,
        ),
        bladeZ + 0.06 + z * eased,
      );
    });
  }

  /** Both rings lie in front of the onion, and are one when the knife is down. */
  #showRing(share: number | undefined): void {
    if (share === undefined) {
      hidePiece(this.#ring);
      hidePiece(this.#goal);
      return;
    }
    this.#ring.position.set(...ringPlace);
    this.#ring.scale.setScalar(ringSize * lerp(widestRing, 1, share));
    this.#goal.position.set(...ringPlace);
    this.#goal.scale.setScalar(ringSize);
  }
}

/** How far the knife comes down while the ring closes, in meters. */
const sinking = 0.3;
/** How many times larger than the onion the ring is at first. */
const widestRing = 2.7;
/**
 * In front of the table and of all hands, so closer to the camera than the onion.
 * That is why the rings are smaller and higher: seen from there, they lie exactly
 * around it.
 */
const ringPlace = [0, 1.09, 0.72] as const;
const ringSize = 0.84;

function buildRing(ring: Thing, color: string): void {
  const shape = createRing(onionRadius * 1.12, 0.026, 6, 40);
  addPart(ring, shape, flat(color)).castShadow = false;
}

function findBladeY(
  step: number,
  latest: number | undefined,
  next: number | undefined,
): number {
  const falling = next === undefined ? 0 : 1 - (next - step) / fallSteps;
  if (falling > 0) return lerp(bladeTopY, bladeDownY, falling * falling);
  const rising =
    latest === undefined ? 1 : (step - latest - restSteps) / riseSteps;
  return lerp(bladeDownY, bladeTopY, clamp(rising, 0, 1));
}

function buildBlade(blade: Thing): void {
  const plate = createSlab(
    [
      [-0.33, -0.12],
      [0.33, -0.26],
      [0.33, 0.24],
      [-0.33, 0.24],
    ],
    0.035,
  );
  addPart(blade, plate, cel("#c9d6d8"), [0, 0, -0.017]);
  const edge = createSlab(
    [
      [-0.33, -0.12],
      [0.33, -0.26],
      [0.33, -0.19],
      [-0.33, -0.05],
    ],
    0.004,
  );
  addDecal(blade, edge, flat("#ffffff"), [0, 0, 0.02]);
  addPart(blade, createBlock(0.7, 0.15, 0.1), cel(palette.iron), [0, 0.26, 0]);
  for (const x of [-0.22, 0, 0.22]) {
    const rivet = createCylinder(0.022, 0.022, 0.02, 8);
    addPart(blade, rivet, cel(palette.acid), [x, 0.26, 0.055]).rotation.x =
      Math.PI / 2;
  }
}

/** Lies on its side, with the cut to the camera, and gets thinner. */
function buildOnion(onion: Thing): void {
  const skin = cel(peelColor);
  const half = addPart(onion, createBall(onionRadius, 24, 16), skin, [
    0,
    0,
    -onionRadius * 0.9,
  ]);
  half.scale.set(1, 1, 1);
  const cut = createCylinder(onionRadius * 0.98, onionRadius * 0.98, 0.05, 28);
  addPart(onion, cut, cel(fleshColor), [0, 0, 0]).rotation.x = Math.PI / 2;
  addRings(onion, 0.028);
}

function buildSlice(slice: Thing): void {
  const body = createCylinder(onionRadius, onionRadius, 0.045, 26);
  addPart(slice, body, cel(fleshColor)).rotation.x = Math.PI / 2;
  const peel = createRing(onionRadius, 0.024, 6, 26);
  addPart(slice, peel, cel(peelColor));
  addRings(slice, 0.025);
}

function addRings(parent: Thing, z: number): void {
  for (const share of [0.82, 0.62, 0.42, 0.2]) {
    const ring = createRing(onionRadius * share, 0.013, 4, 24);
    const paint = flat("#b06a9c", { isPulledForward: true });
    addDecal(parent, ring, paint, [0, 0, z]).scale.z = 0.1;
  }
}
