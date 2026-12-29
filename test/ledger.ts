import type { BoardEvent, BoardView } from "../src/shared/board.ts";

/**
 * Follows the board by its events alone. Whoever misses one, gets one twice or
 * in the wrong order ends up with something else than the server.
 */
export class Ledger {
  readonly pads: number[];
  readonly cash: number[];
  /** The owners by the number of the pad. */
  readonly turfs: Map<number, number>;
  /** The pads of all turfs with a watchtower. */
  readonly towers: Set<number>;

  constructor(board: BoardView) {
    this.pads = board.figures.map(({ pad }) => pad);
    this.cash = board.figures.map(({ cash }) => cash);
    this.turfs = new Map(board.turfs.map(({ pad, owner }) => [pad, owner]));
    this.towers = new Set(
      board.turfs.filter(({ isExtended }) => isExtended).map(({ pad }) => pad),
    );
  }

  add(event: BoardEvent): void {
    switch (event.type) {
      case "STEPPED":
      case "TRAPPED":
      case "CART_RIDDEN":
        return this.#move(event.figure, event.from, event.to);
      case "SWAPPED":
        this.#move(event.figure, event.from, event.to);
        return this.#move(event.other, event.to, event.from);
      case "TOLL_PAID":
        this.#pay(event.figure, -event.amount);
        return this.#pay(event.owner, event.amount);
      case "DUEL_WON":
        this.#pay(event.loser, -event.amount);
        return this.#pay(event.winner, event.amount);
      case "CASH_STOLEN":
        this.#pay(event.other, -event.amount);
        return this.#pay(event.figure, event.amount);
      case "TURFS_TRADED":
        this.turfs.set(event.taken, event.figure);
        this.turfs.set(event.given, event.other);
        return;
      case "CASH_FOUND":
      case "STEW_LEFTOVERS":
      case "PAID_OUT":
      case "BET_WON":
        return this.#pay(event.figure, event.amount);
      case "ITEM_BOUGHT":
        return this.#pay(event.figure, -event.price);
      case "TURF_DEALT":
        this.turfs.set(event.pad, event.figure);
        return;
      case "TURF_CLAIMED":
      case "TURF_TAKEN_OVER":
        this.turfs.set(event.pad, event.figure);
        return this.#pay(event.figure, -event.price);
      case "TURF_EXTENDED":
        if (this.turfs.get(event.pad) !== event.figure) {
          throw new Error(`Pad ${event.pad} belongs to somebody else`);
        }
        this.towers.add(event.pad);
        return this.#pay(event.figure, -event.price);
    }
  }

  #move(figure: number, from: number, to: number): void {
    if (this.pads[figure] !== from) {
      throw new Error(`Figure ${figure} is not on pad ${from}`);
    }
    this.pads[figure] = to;
  }

  #pay(figure: number, amount: number): void {
    this.cash[figure] = (this.cash[figure] ?? 0) + amount;
  }
}
