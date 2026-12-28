import type { Bone } from "three";
import type { Packet } from "../../../shared/minigames/wrecking-ball.ts";
import { type Pawn, stepsPerSecond } from "../../../shared/movement.ts";
import { findPacketHeight } from "../../minigames/wrecking-ball/flat-picture.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, layDown, type Thing } from "../ink/parts.ts";
import { chip, Debris } from "../minigame/debris.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBox,
  createCylinder,
  createDisc,
  createPanel,
  createRing,
} from "../shapes/geometries.ts";

/** Somebody throws the wages down here, and always to the same bad places. */
export class PayPacket {
  readonly #packet: Bone;
  readonly #target: Bone;
  readonly #coins: Debris;
  readonly #scraps: Debris;
  /** What has already been told about the packet of this swing. */
  #seen = { swing: -1, isGone: false };

  constructor(pieces: Pieces) {
    this.#packet = pieces.add(buildPacket);
    this.#target = pieces.add((piece) => {
      const paint = flat(palette.acid, { isPulledForward: true });
      for (const [size, thickness] of [
        [0.78, 0.07],
        [0.4, 0.05],
      ] as const) {
        const ring = createRing(size, thickness, 4, 30);
        layDown(addDecal(piece, ring, paint)).scale.z = 0.1;
      }
      for (const turn of [0, Math.PI / 2]) {
        const bar = layDown(addDecal(piece, createPanel(2, 0.07), paint));
        bar.rotation.z = turn;
      }
    });
    this.#coins = new Debris(pieces, {
      shapes: [
        (piece) => {
          const coin = createCylinder(0.13, 0.13, 0.04, 14);
          addPart(piece, coin, cel(palette.acid)).rotation.x = Math.PI / 2;
        },
      ],
      count: 16,
      life: 0.9,
      gravity: 13,
    });
    this.#scraps = new Debris(pieces, {
      shapes: [
        chip(0.2, 0.16, "#c48a4a", 0.02),
        chip(0.14, 0.2, palette.bone, 0.02),
      ],
      count: 12,
      life: 1,
      gravity: 6,
    });
  }

  show(
    packet: Packet | undefined,
    pawns: readonly Pawn[],
    {
      step,
      seconds,
      isCalm,
    }: { step: number; seconds: number; isCalm: boolean },
  ): void {
    this.#coins.advance(seconds);
    this.#scraps.advance(seconds);
    const isGone =
      !packet || packet.taken !== undefined || step >= packet.smashedAt;
    if (packet) this.#tell(packet, pawns, isGone, step);
    if (isGone) {
      hidePiece(this.#packet);
      hidePiece(this.#target);
      return;
    }
    const height = findPacketHeight(packet, step);
    const spin = isCalm ? 0 : height * 1.3;
    this.#packet.position.set(packet.x, height, packet.z);
    this.#packet.rotation.set(0, 0.2 + spin, 0.5 * Math.sin(spin));
    this.#packet.scale.setScalar(1);
    const beat = isCalm ? 0 : 0.07 * Math.sin(step * 0.55);
    this.#target.position.set(packet.x, 0.07, packet.z);
    this.#target.rotation.y = isCalm ? 0 : step * 0.03;
    this.#target.scale.setScalar(1 + beat);
  }

  /** Coins for whoever got it, scraps if it was the ball. */
  #tell(
    { swing, x, z, taken, smashedAt }: Packet,
    pawns: readonly Pawn[],
    isGone: boolean,
    step: number,
  ): void {
    if (swing !== this.#seen.swing) this.#seen = { swing, isGone: false };
    if (!isGone || this.#seen.isGone) return;
    this.#seen.isGone = true;
    // Whoever opens the page later does not see all of it once more.
    if (step - (taken?.step ?? smashedAt) > stepsPerSecond / 2) return;
    const winner = taken && pawns[taken.by];
    if (winner) {
      this.#coins.burst([winner.x, 2.1, winner.z], 8, [0, 3.6, 0.3], 1.7);
    } else {
      this.#coins.burst([x, 0.5, z], 4, [0, 4, 0.4], 3);
      this.#scraps.burst([x, 0.5, z], 9, [0, 4, 0.4], 3);
    }
  }
}

/** Brown paper, and nobody ever counts what is in it. */
function buildPacket(packet: Thing): void {
  const paper = createBox(0.66, 0.86, 0.26, 0.05);
  addPart(packet, paper, cel("#c48a4a"), [0, 0.45, 0]);
  const flap = createBox(0.7, 0.16, 0.3, 0.03);
  addPart(packet, flap, cel(palette.darkPlank), [0, 0.86, 0]);
  for (const side of [-1, 1]) {
    const label = addDecal(packet, createDisc(0.21, 20), flat(palette.acid), [
      0,
      0.42,
      side * 0.136,
    ]);
    const inner = addDecal(
      packet,
      createRing(0.14, 0.02, 4, 20),
      flat(palette.ink),
      [0, 0.42, side * 0.142],
    );
    if (side < 0) label.rotation.y = inner.rotation.y = Math.PI;
  }
}
