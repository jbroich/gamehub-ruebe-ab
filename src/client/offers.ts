import type {
  BoardEvent,
  BoardView,
  Choice,
  DecisionKind,
} from "../shared/board.ts";
import type { PlayerView } from "../shared/messages.ts";
import { askPlayer, isAboutSomebody, type Question } from "./decisions.ts";
import { nameOf } from "./news.ts";

/** A question that somebody has to answer, as everybody else sees it. */
export interface Offer {
  readonly figure: number;
  readonly kind: DecisionKind;
  readonly title: string;
  readonly options: Question["options"];
  /** The position of what was chosen. Missing as long as that is open. */
  readonly chosen?: number;
}

const titles: Partial<Record<DecisionKind, string>> = {
  DIE: "Welcher Würfel?",
  WAY: "Wo lang?",
  EXTEND: "Wachturm aufs eigene Revier?",
  SWAP: "Mit wem den Platz tauschen?",
  DUEL: "Wen zum Duell fordern?",
  KIOSK: "Was kaufen am Kiosk?",
  ITEM: "Was benutzen?",
  PADLOCK: "Welches Revier absperren?",
  HAND_CART: "Wohin mit der Karre?",
  GLUE: "Wem die Füße festkleben?",
  LONG_FINGERS: "Wem in die Tasche greifen?",
  LOADED_DIE: "Welche Zahl soll es sein?",
  BETTING_SLIP: "Wer gewinnt das nächste Minispiel?",
  MOVING_VAN: "Welches Revier einsacken?",
  VAN_LOAD: "Welches Revier dafür hergeben?",
};

/** What somebody else is asked right now. Nothing if nobody is. */
export function findOffer(
  board: BoardView,
  players: readonly PlayerView[],
): Offer | undefined {
  const { othersDecision: decision, you } = board;
  if (!decision) return undefined;
  const { figure, kind } = decision;
  // Everything in it depends on who is asked, and none of that is a secret.
  const question = askPlayer(decision, { ...board, you: figure }, players);
  const turf = board.turfs.find(
    ({ pad }) => pad === board.figures[figure]?.pad,
  );
  const owner =
    turf && (turf.owner === you ? "Dir" : nameOf(players, turf.owner));
  return {
    figure,
    kind,
    title:
      kind === "TURF"
        ? owner
          ? `${owner} das Revier klauen?`
          : "Freies Revier krallen?"
        : (titles[kind] ?? question.title),
    options: question.options.map((option) =>
      isAboutSomebody(kind) && option.choice === you
        ? { ...option, label: "Dich!" }
        : option,
    ),
  };
}

/** What somebody answers in this event, if it is an answer at all. */
function readAnswer(
  event: BoardEvent,
): { figure: number; kind: DecisionKind; choice: Choice } | undefined {
  if (event.type === "DECIDED") return event;
  return event.type === "PICKED"
    ? { figure: event.figure, kind: "DIE", choice: event.die }
    : undefined;
}

/** Remembers the options, because the board forgets them with the answer. */
export class OfferMemory {
  #latest: Offer | undefined;

  /**
   * What somebody else has to decide, and then for a moment what they chose.
   * @param running What everybody sees happen right now.
   */
  follow(
    board: BoardView,
    players: readonly PlayerView[],
    running: readonly BoardEvent[],
  ): Offer | undefined {
    const open = findOffer(board, players);
    if (open || board.decision) return (this.#latest = open);
    const latest = this.#latest;
    if (!latest) return undefined;
    const answer = running
      .map(readAnswer)
      .findLast(
        (one) => one?.figure === latest.figure && one.kind === latest.kind,
      );
    if (answer) {
      const chosen = latest.options.findIndex(
        ({ choice }) => choice === answer.choice,
      );
      return (this.#latest = { ...latest, chosen });
    }
    // The answer is known before anybody has seen it.
    const isStillToCome =
      latest.chosen === undefined && board.turn?.figure === latest.figure;
    return (this.#latest = isStillToCome ? latest : undefined);
  }
}
