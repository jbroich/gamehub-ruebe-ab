import { type Bone, MathUtils, Vector3 } from "three";
import { cel } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart, addRod, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { createBox, createCylinder, createRing } from "../shapes/geometries.ts";
import { crateDepth, slingHeight } from "./measures.ts";

const cableLength = 16;
const windsockLength = 0.72;

/**
 * One hook with the ropes that hold a crate at its corners. The windsock on it
 * is where everybody looks anyway.
 */
export class Hook {
  readonly #hook: Bone;
  readonly #slings: Bone;
  readonly #windsock: Bone;
  readonly #offset = new Vector3();

  constructor(pieces: Pieces) {
    this.#hook = pieces.add(buildHook);
    this.#slings = pieces.add(buildSlings);
    this.#windsock = pieces.add(buildWindsock);
  }

  /** @param place Where the bottom of the ropes is, in the middle of the crate. */
  show(
    place: { readonly x: number; readonly y: number; readonly z: number },
    options: {
      /** Half of the width between the ropes. */
      readonly halfWidth: number;
      /** How far it swings to the right, as an angle. */
      readonly tilt: number;
      /** Without a crate, the ropes fall together. */
      readonly isLoaded: boolean;
      readonly wind: number;
      /** For everything that flutters. */
      readonly beat: number;
    },
  ): void {
    const { halfWidth, tilt, isLoaded, wind, beat } = options;
    for (const joint of [this.#hook, this.#slings]) {
      joint.position.set(place.x, place.y, place.z);
      joint.rotation.z = tilt;
      joint.scale.setScalar(1);
    }
    this.#slings.scale.x = isLoaded ? halfWidth : 0.3;
    const attached = this.#offset.set(0.16, slingHeight + 0.4, 0.05);
    attached.applyEuler(this.#hook.rotation).add(this.#hook.position);
    this.#windsock.position.copy(attached);
    const flutter =
      wind * 0.13 * Math.sin(beat * 23) + 0.05 * Math.sin(beat * 3);
    const lift = MathUtils.smoothstep(wind, 0, 0.7);
    this.#windsock.rotation.z = -1.35 * (1 - lift) + flutter;
    this.#windsock.scale.setScalar(1);
  }

  hide(): void {
    for (const joint of [this.#hook, this.#slings, this.#windsock]) {
      hidePiece(joint);
    }
  }
}

/** The origin is where the ropes end, in the middle of the crate. */
function buildHook(hook: Thing): void {
  const iron = cel(palette.iron);
  const top = new Vector3(0, slingHeight + cableLength, 0);
  addRod(hook, new Vector3(0, slingHeight + 0.5, 0), top, 0.035, iron);
  const block = createBox(0.34, 0.44, 0.24, 0.05);
  addPart(hook, block, cel(palette.acid), [0, slingHeight + 0.36, 0]);
  const band = createBox(0.36, 0.1, 0.26, 0.02);
  addPart(hook, band, cel(palette.ink), [0, slingHeight + 0.36, 0]);
  const ring = createRing(0.11, 0.04, 8, 16);
  addPart(hook, ring, cel(palette.slate), [0, slingHeight + 0.05, 0]);
}

/** One meter to each side, to be stretched to the width of the crate. */
function buildSlings(slings: Thing): void {
  const rope = cel("#2a2230");
  const top = new Vector3(0, slingHeight, 0);
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      const corner = new Vector3(x * 0.97, 0, z * (crateDepth / 2 - 0.02));
      addRod(slings, corner, top, 0.02, rope);
    }
  }
}

/** Points to where the wind goes. The origin is where it is tied to. */
function buildWindsock(windsock: Thing): void {
  const segments = 4;
  const length = windsockLength / segments;
  for (let segment = 0; segment < segments; segment++) {
    const radius = (place: number) => 0.14 - 0.018 * place;
    const cloth = createCylinder(
      radius(segment + 1),
      radius(segment),
      length,
      12,
    );
    const color = segment % 2 ? palette.bone : palette.red;
    const part = addPart(windsock, cloth, cel(color), [
      (segment + 0.5) * length,
      0,
      0,
    ]);
    part.rotation.z = -Math.PI / 2;
  }
}
