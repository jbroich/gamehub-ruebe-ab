import type { BoardEvent } from "../../../shared/board.ts";

/** What somebody gets, or loses if the amount is negative. */
export interface Payment {
  readonly figure: number;
  readonly amount: number;
}

const nobody: readonly Payment[] = [];

/** Whoever is broke pays nothing, and that is no payment. */
function isWorthIt({ amount }: Payment): boolean {
  return amount !== 0;
}

function transfer(from: number, to: number, amount: number): Payment[] {
  return [
    { figure: from, amount: -amount },
    { figure: to, amount },
  ].filter(isWorthIt);
}

/** Everybody whose cash changes. */
export function paymentsIn(event: BoardEvent): readonly Payment[] {
  switch (event.type) {
    case "CASH_FOUND":
    case "STEW_LEFTOVERS":
    case "PAID_OUT":
    case "BET_WON":
      return [{ figure: event.figure, amount: event.amount }].filter(isWorthIt);
    case "TURF_CLAIMED":
    case "TURF_TAKEN_OVER":
    case "TURF_EXTENDED":
    case "ITEM_BOUGHT":
      return [{ figure: event.figure, amount: -event.price }];
    case "TOLL_PAID":
      return transfer(event.figure, event.owner, event.amount);
    case "CASH_STOLEN":
      return transfer(event.other, event.figure, event.amount);
    case "DUEL_WON":
      return transfer(event.loser, event.winner, event.amount);
    default:
      return nobody;
  }
}
