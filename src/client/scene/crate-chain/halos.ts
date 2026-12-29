import type { Bone, Quaternion, Vector3 } from "three";
import { flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createCutout,
  createDisc,
  type FlatPoint,
} from "../shapes/geometries.ts";

/** More than that never are on their way in both chains. */
const haloCount = 10;

/** Golden rays behind everything that has only been caught exactly so far. */
export class Halos {
  readonly #joints: readonly Bone[];
  #used = 0;

  constructor(pieces: Pieces) {
    this.#joints = Array.from({ length: haloCount }, () =>
      pieces.add(buildHalo),
    );
  }

  hideAll(): void {
    this.#used = 0;
    for (const joint of this.#joints) hidePiece(joint);
  }

  /** @param towardsCamera How the camera is turned, so that it stays flat. */
  show(place: Vector3, beat: number, towardsCamera: Quaternion): void {
    const joint = this.#joints[this.#used++];
    if (!joint) return;
    joint.quaternion.copy(towardsCamera);
    joint.rotateZ(beat * 1.6);
    // Behind the thing, seen from the camera.
    joint.position.set(0, 0, -0.45).applyQuaternion(towardsCamera).add(place);
    joint.scale.setScalar(1 + 0.08 * Math.sin(beat * 9));
  }
}

/** A bright disc behind the one thing that is on its way to the own hands. */
export class NextMark {
  readonly #joint: Bone;

  constructor(pieces: Pieces) {
    this.#joint = pieces.add((mark) => {
      for (const [size, color, layer] of [
        [0.8, palette.ink, 0],
        [0.72, palette.bone, 0.01],
      ] as const) {
        addDecal(mark, createDisc(size, 32), flat(color), [0, 0, layer]);
      }
    });
  }

  hide(): void {
    hidePiece(this.#joint);
  }

  /** @param towardsCamera How the camera is turned, so that it stays round. */
  show(place: Vector3, towardsCamera: Quaternion): void {
    this.#joint.quaternion.copy(towardsCamera);
    // Behind the thing and behind its golden rays.
    this.#joint.position
      .set(0, 0, -0.6)
      .applyQuaternion(towardsCamera)
      .add(place);
    this.#joint.scale.setScalar(1);
  }
}

function buildHalo(halo: Thing): void {
  const rays = (size: number): FlatPoint[] =>
    Array.from({ length: 24 }, (_, corner) => {
      const angle = (corner / 24) * 2 * Math.PI;
      const radius = size * (corner % 2 ? 0.72 : 1);
      return [Math.cos(angle) * radius, Math.sin(angle) * radius];
    });
  addDecal(halo, createCutout(rays(0.62)), flat(palette.ink));
  addDecal(halo, createCutout(rays(0.55)), flat(palette.acid), [0, 0, 0.01]);
  const inner = createCutout(rays(0.42));
  addDecal(halo, inner, flat(palette.lampCore), [0, 0, 0.02]);
}
