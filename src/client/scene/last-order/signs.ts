import type { Bone } from "three";
import {
  ingredients,
  type Kitchen,
} from "../../../shared/minigames/last-order.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { buildFoodSign, buildSignGlow } from "./food.ts";
import { findSign } from "./kitchen.ts";

/**
 * The boards above the crates. Whatever the own player still needs lights up, so
 * nobody has to search.
 */
export class Signs {
  readonly #signs: readonly { readonly board: Bone; readonly glow: Bone }[];

  constructor(pieces: Pieces, kitchen: Kitchen) {
    this.#signs = kitchen.crates.map((crate, kind) => {
      const { at, turn } = findSign(kitchen, crate);
      const ingredient = ingredients[kind] ?? "FISH";
      const board = pieces.add((sign) => buildFoodSign(sign, ingredient));
      const glow = pieces.add(buildSignGlow);
      for (const piece of [board, glow]) {
        piece.position.copy(at);
        piece.rotation.y = turn;
      }
      return { board, glow };
    });
  }

  /** @param wanted What the own player could get right now. */
  show(wanted: readonly number[], seconds: number, isCalm: boolean): void {
    this.#signs.forEach(({ board, glow }, kind) => {
      const isWanted = wanted.includes(kind);
      const beat = isCalm ? 0.5 : 0.5 + 0.5 * Math.sin(seconds * 6);
      const size = isWanted ? 1.05 + 0.08 * beat : 1;
      board.scale.setScalar(size);
      if (isWanted) glow.scale.setScalar(size + 0.04 * beat);
      else hidePiece(glow);
    });
  }
}
