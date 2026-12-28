import { type Bone, MathUtils } from "three";
import { colorOf } from "../../characters.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, type Thing } from "../ink/parts.ts";
import { figureNames, type FigureName } from "../figures/cast.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBlock,
  createCutout,
  createTube,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { handX, handZ, tableY } from "./measures.ts";
import { Vector3 } from "three";

const stripCount = 8;
const gravity = 7;
const flashSeconds = 0.32;
/** A bundle of cash for so much that somebody has earned. */
const worthPerBundle = 10;
const mostBundles = 14;

interface Strip {
  readonly joint: Bone;
  readonly velocity: Vector3;
  readonly spin: number;
}

/** Peel that flies off, and the money of everybody who was quicker. */
export class Peelings {
  readonly #strips: readonly (readonly Strip[])[];
  readonly #flashes: readonly Bone[];
  readonly #bundles: readonly (readonly Bone[])[];
  readonly #places: readonly number[];

  constructor(
    pieces: Pieces,
    places: readonly number[],
    cast: readonly FigureName[],
  ) {
    this.#places = places;
    this.#strips = places.map((_, position) => {
      const { between } = createRandom(position * 31 + 5);
      const color = colorOf(figureNames.indexOf(cast[position] ?? "KNARZ"));
      return Array.from({ length: stripCount }, (_, index) => ({
        joint: pieces.add((strip) => buildStrip(strip, color, index)),
        velocity: new Vector3(
          between(-1.9, 1.9),
          between(2.2, 4.6),
          between(0.3, 1.5),
        ),
        spin: between(-9, 9),
      }));
    });
    this.#flashes = places.map(() => pieces.add(buildFlash));
    this.#bundles = places.map(() =>
      Array.from({ length: mostBundles }, () => pieces.add(buildBundle)),
    );
  }

  /** @param seconds Since the roller got this hand, or undefined. */
  showPeel(position: number, seconds: number | undefined): void {
    const x = (this.#places[position] ?? 0) + handX;
    const flash = this.#flashes[position];
    if (flash) {
      const share = (seconds ?? Infinity) / flashSeconds;
      if (share < 1) {
        flash.position.set(x, tableY + 0.3, handZ + 0.4);
        flash.scale.setScalar(0.7 + 0.6 * Math.sqrt(share));
        flash.rotation.z = share * 0.6;
      } else hidePiece(flash);
    }
    this.#strips[position]?.forEach(({ joint, velocity, spin }) => {
      if (seconds === undefined) return hidePiece(joint);
      const height =
        tableY + 0.25 + velocity.y * seconds - (gravity * seconds ** 2) / 2;
      // They stay where they come down: on the floor in front of the machine.
      const flight = Math.min(seconds, (2 * velocity.y) / gravity + 0.35);
      joint.position.set(
        x + velocity.x * flight * 0.55,
        Math.max(0.06, height),
        handZ + 0.35 + velocity.z * flight,
      );
      const turn = spin * flight;
      joint.rotation.set(turn, turn * 0.6, turn * 0.8);
      joint.scale.setScalar(MathUtils.smoothstep(seconds, -0.01, 0.05));
    });
  }

  showCash(position: number, gain: number): void {
    const x = (this.#places[position] ?? 0) - 0.42;
    const count = Math.min(mostBundles, Math.round(gain / worthPerBundle));
    this.#bundles[position]?.forEach((bundle, index) => {
      if (index >= count) return hidePiece(bundle);
      const layer = Math.floor(index / 2);
      const side = index % 2 ? 0.14 : -0.14;
      bundle.position.set(x + side, tableY + 0.045 + layer * 0.085, 0.98);
      bundle.rotation.y = ((index * 7) % 5) * 0.06 - 0.12;
      bundle.scale.setScalar(1);
    });
  }
}

/** Curls up like everything that was peeled in one go. */
function buildStrip(strip: Thing, color: string, index: number): void {
  const turns = 1.4 + (index % 3) * 0.35;
  const points = Array.from({ length: 14 }, (_, step) => {
    const share = step / 13;
    const angle = share * turns * Math.PI * 2;
    const radius = 0.13 - share * 0.05;
    return new Vector3(
      Math.cos(angle) * radius,
      (share - 0.5) * 0.34,
      Math.sin(angle) * radius,
    );
  });
  const tube = createTube(points, { radius: 0.036, segments: 26, sides: 5 });
  addPart(strip, tube, cel(index % 4 ? color : "#f0dfae"));
}

function buildFlash(flash: Thing): void {
  const star = (outer: number, inner: number): FlatPoint[] =>
    Array.from({ length: 20 }, (_, corner) => {
      const angle = (corner / 20) * Math.PI * 2;
      const reach = corner % 2 ? inner : corner % 4 ? outer * 0.75 : outer;
      return [Math.cos(angle) * reach, Math.sin(angle) * reach] as const;
    });
  addPart(flash, createCutout(star(0.72, 0.36)), flat(palette.acid));
  const core = createCutout(star(0.44, 0.24));
  addDecal(flash, core, flat(palette.bone), [0, 0, 0.012]);
}

function buildBundle(bundle: Thing): void {
  const notes = createBlock(0.25, 0.08, 0.15);
  addPart(bundle, notes, cel(palette.leaf));
  const band = createBlock(0.07, 0.086, 0.156);
  addPart(bundle, band, cel(palette.bone));
}
