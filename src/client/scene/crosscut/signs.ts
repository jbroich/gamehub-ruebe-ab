import type { Bone } from "three";
import {
  type Crew,
  crosscut,
  findOrder,
  type Order,
  type Saw,
} from "../../../shared/minigames/crosscut.ts";
import type { Pawn } from "../../../shared/movement.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { type BoardMood, buildWordBoard } from "../minigame/word-board.ts";
import { handleX, pumpkinRadius } from "./measures.ts";

const boards: Readonly<Record<Order, readonly [string, BoardMood]>> = {
  PULL: ["ZIEHEN", "GO"],
  LET_GO: ["LOSLASSEN", "STOP"],
  WAIT: ["WARTEN", "WAIT"],
  STRIKE: ["SCHLAG!", "GO"],
  STUCK: ["KLEMMT", "STOP"],
};
const orders = Object.keys(boards) as Order[];
/** How quickly a new board jumps to its size, per second. */
const eagerness = 22;

/**
 * Says in one word what the own hands have to do now. It hangs at the own handle
 * or in front of the wedge, because nobody can look anywhere else.
 */
export class Sign {
  readonly #boards: Readonly<Record<Order, Bone>>;
  readonly #position: number;
  readonly #crew: Crew;
  #shown: Order = "WAIT";
  #size = 1;

  constructor(pieces: Pieces, position: number, crew: Crew) {
    this.#position = position;
    this.#crew = crew;
    const built = orders.map((order) => {
      const [text, mood] = boards[order];
      const height = position === crew.top ? 0.36 : 0.3;
      return [
        order,
        pieces.add((board) => buildWordBoard(board, text, mood, height)),
      ] as const;
    });
    this.#boards = Object.fromEntries(built) as Record<Order, Bone>;
  }

  /**
   * @param middle Where the middle of the saw is right now.
   * @param topY How high the pumpkin has got.
   */
  show(
    pawns: readonly Pawn[],
    saw: Saw,
    { x, bladeX, topY }: { x: number; bladeX: number; topY: number },
    seconds: number,
    isShown: boolean,
  ): void {
    const order = findOrder(pawns, this.#position, this.#crew, saw);
    if (order !== this.#shown) this.#size = 0.6;
    this.#shown = order;
    this.#size += (1 - this.#size) * Math.min(1, eagerness * seconds);
    for (const other of orders) {
      const board = this.#boards[other];
      if (other !== order || !isShown) {
        hidePiece(board);
        continue;
      }
      const isLoud = order !== "WAIT";
      board.scale.setScalar(this.#size * (isLoud ? 1 : 0.82));
      if (this.#position === this.#crew.top) {
        board.position.set(x, topY - 0.42, pumpkinRadius + 0.2);
        continue;
      }
      const side = this.#position === this.#crew.left ? -1 : 1;
      const end = bladeX + side * (handleX + 0.16);
      board.position.set(end, crosscut.sawY - 0.52, 0.42);
    }
  }
}
