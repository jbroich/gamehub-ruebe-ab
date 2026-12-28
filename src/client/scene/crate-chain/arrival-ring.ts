import type { Bone, Quaternion } from "three";
import type { Arrival } from "../../minigames/crate-chain/shown-chains.ts";
import { flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, type Position, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { createRing } from "../shapes/geometries.ts";

const radius = 0.46;
/** Earlier than that, nobody has to look at it. In steps. */
const longestWarning = 30;
/** By how much it is larger for every step that is left. */
const growth = 0.075;

/** Closes around the own hands in the moment in which something arrives. */
export class ArrivalRing {
  readonly #target: Bone;
  readonly #closing: Bone;

  constructor(pieces: Pieces) {
    this.#target = pieces.add((ring) => build(ring, 0.045, palette.bone));
    this.#closing = pieces.add((ring) => build(ring, 0.05, palette.acid));
  }

  hide(): void {
    hidePiece(this.#target);
    hidePiece(this.#closing);
  }

  /** @param towardsCamera How the camera is turned, so that it stays round. */
  show(
    { remaining }: Arrival,
    place: Position,
    towardsCamera: Quaternion,
  ): void {
    if (remaining > longestWarning) return this.hide();
    for (const joint of [this.#target, this.#closing]) {
      joint.position.set(...place);
      joint.quaternion.copy(towardsCamera);
    }
    this.#target.scale.setScalar(1);
    this.#closing.scale.setScalar(1 + Math.max(0, remaining) * growth);
  }
}

function build(ring: Thing, thickness: number, color: string): void {
  for (const [size, paint, layer] of [
    [thickness + 0.028, palette.ink, 0],
    [thickness, color, 0.02],
  ] as const) {
    const shape = createRing(radius, size, 6, 30);
    const part = addDecal(ring, shape, flat(paint), [0, 0, layer]);
    part.scale.z = 0.1;
  }
}
