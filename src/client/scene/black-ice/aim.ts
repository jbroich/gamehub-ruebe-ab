import type { Bone } from "three";
import {
  blackIce as rules,
  findReach,
  type IceRink,
} from "../../../shared/minigames/black-ice.ts";
import type { Pawn } from "../../../shared/movement.ts";
import { flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, layDown, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createCutout,
  createPanel,
  createRing,
  type FlatPoint,
} from "../shapes/geometries.ts";

const dashDistance = 0.42;
const dashCount = Math.ceil(rules.longestReach / dashDistance);
const color = palette.red;

/** Where the own block would come to rest if nothing was in its way. */
export class Aim {
  readonly #dashes: readonly Bone[];
  readonly #tip: Bone;

  constructor(pieces: Pieces) {
    this.#dashes = Array.from({ length: dashCount }, () =>
      pieces.add(buildDash),
    );
    this.#tip = pieces.add(buildTip);
  }

  hide(): void {
    for (const dash of this.#dashes) hidePiece(dash);
    hidePiece(this.#tip);
  }

  show(rink: IceRink, pawn: Pawn, position: number, step: number): void {
    const { x, z } = rink.preparePush(pawn, position, Math.floor(step));
    const reach = findReach(pawn.windUpSteps ?? 0);
    const turn = Math.atan2(pawn.facingX, pawn.facingZ);
    const place = (joint: Bone, distance: number) => {
      joint.position.set(
        x + pawn.facingX * distance,
        0.02,
        z + pawn.facingZ * distance,
      );
      joint.rotation.y = turn;
      joint.scale.setScalar(1);
    };
    const { radius } = rules.block;
    this.#dashes.forEach((dash, index) => {
      const distance = radius + 0.2 + index * dashDistance;
      if (distance > reach - radius - 0.3) hidePiece(dash);
      else place(dash, distance);
    });
    place(this.#tip, reach);
  }
}

function lay(
  piece: Thing,
  shape: ReturnType<typeof createPanel>,
  paint: string,
  layer: number,
): ReturnType<typeof layDown> {
  const decal = flat(paint, { isPulledForward: true });
  return layDown(addDecal(piece, shape, decal, [0, layer, 0]));
}

function buildDash(dash: Thing): void {
  lay(dash, createPanel(0.21, 0.34), palette.ink, 0);
  lay(dash, createPanel(0.12, 0.25), color, 0.004);
}

/** A ring as large as the block, with an arrow in it. */
function buildTip(tip: Thing): void {
  const { radius } = rules.block;
  lay(tip, createRing(radius, 0.075, 6), palette.ink, 0).scale.z = 0.05;
  lay(tip, createRing(radius, 0.04, 6), color, 0.008).scale.z = 0.05;
  // Away from whoever pushes, which is up in the drawing after half a turn.
  const arrow = (size: number): FlatPoint[] => [
    [0, -0.36 * size],
    [0.2 * size, 0.14 * size],
    [-0.2 * size, 0.14 * size],
  ];
  lay(tip, createCutout(arrow(1)), palette.ink, 0);
  lay(tip, createCutout(arrow(0.6)), color, 0.004);
}
