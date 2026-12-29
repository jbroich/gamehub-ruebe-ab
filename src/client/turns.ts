import type { BoardView } from "../shared/board.ts";
import type { PlayerView } from "../shared/messages.ts";
import { kioskName } from "./items.ts";
import { nameOf } from "./news.ts";

/** Who has the turn after the current one, or nobody before a minigame. */
export function findNextFigure({ order, turn }: BoardView): number | undefined {
  return turn && order[order.indexOf(turn.figure) + 1];
}

/** Tells whoever has to wait what for, and who comes next. */
export function describeTurn(
  board: BoardView,
  players: readonly PlayerView[],
): { now: string; next: string } | undefined {
  const { turn, you } = board;
  if (!turn) return undefined;
  const next = findNextFigure(board);
  return {
    now:
      turn.figure === you ? describeOwn(board) : describeOther(board, players),
    next:
      next === undefined
        ? "Danach: Minispiel"
        : next === you
          ? "Danach bist du dran!"
          : `Danach: ${nameOf(players, next)}`,
  };
}

/** Only while there is nothing to decide, because the question says it all. */
function describeOwn({ phase, game }: BoardView): string {
  if (game?.kind === "STEW") return "Du hast es ihnen eingebrockt.";
  switch (phase) {
    case "ROLL":
      return "Du bist dran! Die Würfel fliegen …";
    case "WALK":
      return "Du latschst los …";
    default:
      return "Du bist angekommen.";
  }
}

function describeOther(
  { phase, turn, figures, turfs, game }: BoardView,
  players: readonly PlayerView[],
): string {
  const figure = turn?.figure ?? 0;
  const name = nameOf(players, figure);
  if (game?.kind === "STEW") return `${name} kocht für alle.`;
  switch (turn?.deciding) {
    case "DIE":
      return `${name} überlegt: die ${turn.dice?.join(" oder die ")}?`;
    case "WAY":
      return `${name} überlegt, wo es langgeht …`;
    case "TURF": {
      const turf = turfs.find(({ pad }) => pad === figures[figure]?.pad);
      return turf
        ? `${name} überlegt: ${nameOf(players, turf.owner)} das Revier abknöpfen?`
        : `${name} überlegt: das Revier krallen?`;
    }
    case "EXTEND":
      return `${name} überlegt: Wachturm aufs Revier?`;
    case "SWAP":
      return `${name} überlegt, wer den Platz räumen muss …`;
    case "DUEL":
      return `${name} überlegt, wer Prügel verdient …`;
    case "KIOSK":
      return `${name} feilscht bei ${kioskName} …`;
    case "ITEM":
      return `${name} kramt in der Tasche …`;
    case "PADLOCK":
      return `${name} überlegt, welches Revier ein Schloss kriegt …`;
    case "HAND_CART":
      return `${name} überlegt, wohin die Karre rollt …`;
    case "GLUE":
      return `${name} überlegt, wem die Füße kleben sollen …`;
  }
  switch (phase) {
    case "ROLL":
      return `${name} würfelt …`;
    case "WALK":
      return `${name} latscht los …`;
    default:
      return `${name} ist angekommen.`;
  }
}
