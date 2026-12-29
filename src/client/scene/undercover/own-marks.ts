import { type Bone, MathUtils } from "three";
import type { Pawn } from "../../../shared/movement.ts";
import { flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createCutout,
  createDisc,
  type FlatPoint,
} from "../shapes/geometries.ts";

/** By this angle, everything leans back that has to be read from above. */
const towardsCamera = -0.5;

/**
 * What only the page of a single player shows: where they are, large and
 * bouncing whenever that has just changed, and whom they would hit right now. It
 * comes from the private details, so no other page could draw it.
 */
export class OwnMarks {
  readonly #arrow: Bone;
  readonly #corners: Bone;
  readonly #halo: Bone;

  constructor(pieces: Pieces, color: string) {
    this.#arrow = pieces.add((arrow) => buildArrow(arrow, color));
    this.#corners = pieces.add(buildCorners);
    this.#halo = pieces.add((halo) => buildHalo(halo, color));
    this.#hide();
  }

  /** @param age For how many steps this has been the own body. */
  show(
    own: Pawn | undefined,
    prey: Pawn | undefined,
    age: number,
    time: number,
    isCalm: boolean,
  ): void {
    if (!own) return this.#hide();
    const presence = 1 - MathUtils.smoothstep(age, 62, 74);
    const bounce = isCalm ? 0 : 0.28 * Math.abs(Math.sin(time * 6));
    // Above the sign with "Du", so that both of them can be seen.
    this.#arrow.position.set(own.x, 3.1 + bounce, own.z);
    this.#arrow.rotation.x = towardsCamera;
    this.#arrow.scale.setScalar(presence * (isCalm ? 1 : 1 + 0.1 * bounce));
    this.#halo.position.set(own.x, 0.62, own.z - 0.3);
    this.#halo.rotation.x = towardsCamera;
    this.#halo.scale.setScalar(1);
    if (!prey) return hidePiece(this.#corners);
    this.#corners.position.set(prey.x, 1.15, prey.z + 0.62);
    this.#corners.rotation.x = towardsCamera;
    this.#corners.scale.setScalar(isCalm ? 1 : 1 + 0.05 * Math.sin(time * 9));
  }

  #hide(): void {
    for (const piece of [this.#arrow, this.#corners, this.#halo]) {
      hidePiece(piece);
    }
  }
}

function buildArrow(arrow: Thing, color: string): void {
  const shape = (more: number): FlatPoint[] => [
    [0, -0.75 - more * 1.5],
    [0.62 + more * 1.5, 0 + more * 0.6],
    [0.26 + more, 0 + more * 0.6],
    [0.26 + more, 0.7 + more],
    [-0.26 - more, 0.7 + more],
    [-0.26 - more, 0 + more * 0.6],
    [-0.62 - more * 1.5, 0 + more * 0.6],
  ];
  const back = addPart(arrow, createCutout(shape(0.1)), flat(palette.bone));
  back.castShadow = false;
  addDecal(arrow, createCutout(shape(0)), flat(color), [0, 0, 0.02]);
}

/** Shines out behind the own body, all around it. */
function buildHalo(halo: Thing, color: string): void {
  const oval = (width: number, height: number) => {
    const disc = createDisc(1, 36);
    disc.scale(width, height, 1);
    return disc;
  };
  const back = addPart(halo, oval(0.7, 1), flat(color));
  back.castShadow = false;
  addDecal(halo, oval(0.63, 0.93), flat("#fff4dc"), [0, 0, 0.012]);
}

/** Four corners in front of somebody, like in a viewfinder. */
function buildCorners(corners: Thing): void {
  const angle: FlatPoint[] = [
    [0.66, 0.92],
    [0.3, 0.92],
    [0.3, 0.8],
    [0.54, 0.8],
    [0.54, 0.5],
    [0.66, 0.5],
  ];
  for (const x of [-1, 1]) {
    for (const y of [-1, 1]) {
      const shape = angle.map(([across, up]) => [across * x, up * y] as const);
      const part = addPart(corners, createCutout(shape), flat("#fff4dc"));
      part.castShadow = false;
    }
  }
}
