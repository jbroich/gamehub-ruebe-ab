import {
  rules,
  type BoardEvent,
  type BoardView,
  type DecisionKind,
  type ItemKind,
} from "../shared/board.ts";
import type { PlayerView } from "../shared/messages.ts";
import { itemTexts } from "./items.ts";
import { areaOf, nameOf } from "./news.ts";
import { findNextFigure } from "./turns.ts";

/**
 * - `CALM`: what somebody else is doing
 * - `OWN`: it is the turn of this player
 * - `NEWS`: something has changed
 * - `LOUD`: something hurts, or everybody has to do something
 */
export type Tone = "CALM" | "OWN" | "NEWS" | "LOUD";

/** The one line that says what is going on. */
export interface Announcement {
  readonly text: string;
  readonly tone: Tone;
  /** Whose face stands next to it. */
  readonly figure?: number;
  readonly item?: ItemKind;
  /** What the news mean, for whoever does not know the rules yet. */
  readonly detail?: string;
  /** Who comes next. Only while there is nothing more important to read. */
  readonly next?: string;
}

/** What nobody has to hear in words, because everybody sees it. */
const silentTypes: ReadonlySet<BoardEvent["type"]> = new Set([
  "ROLLED",
  "STEPPED",
]);

/**
 * Decides what is the most important thing to know right now. There is a single
 * line for it, so nothing else may tell the same or something else meanwhile.
 * @param running What everybody sees happen, the latest comes last.
 */
export function announce(
  board: BoardView,
  players: readonly PlayerView[],
  running: readonly BoardEvent[],
): Announcement | undefined {
  // These have a stage of their own.
  if (board.phase === "AWARDS" || board.phase === "FINISHED") return undefined;
  // Everybody is paid at the same moment, and cares for their own share first.
  const payday = running.find(
    (event) => event.type === "PAID_OUT" && event.figure === board.you,
  );
  const isAboutBet = running.some(
    ({ type }) => type === "BET_WON" || type === "BET_LOST",
  );
  if (!isAboutBet && payday?.type === "PAID_OUT") {
    const text = `Zahltag! ${payday.amount} Kohle für dich.`;
    return { text, tone: "NEWS", figure: board.you };
  }
  const event = running.findLast(({ type }) => !silentTypes.has(type));
  // Who is with whom stands across the whole picture, see `StewHeadline`. The
  // same goes for who stands where before the last round.
  if (event?.type === "TEAMS_DRAWN") return undefined;
  if (event?.type === "ROUND_STARTED" && event.isLast) return undefined;
  const news = event && describeEvent(event, board, players);
  if (!news) return describeState(board, players);
  const detail = explainEvent(event, board, players);
  return { ...news, ...(detail && { detail }) };
}

/** As long as nothing happens that is worth a line. */
function describeState(
  board: BoardView,
  players: readonly PlayerView[],
): Announcement | undefined {
  const { turn, you } = board;
  if (!turn) return undefined;
  const next = findNextFigure(board);
  const common = {
    figure: turn.figure,
    next:
      next === undefined
        ? "Danach: Minispiel"
        : next === you
          ? "Danach bist du dran!"
          : `Danach: ${nameOf(players, next)}`,
  };
  if (board.game?.kind === "STEW") {
    const isOwn = turn.figure === you;
    const text = isOwn
      ? "Du kochst für alle"
      : `${nameOf(players, turn.figure)} kocht für alle`;
    return { ...common, text, tone: "CALM" };
  }
  if (turn.figure === you) {
    return { ...common, text: "Du bist dran!", tone: "OWN" };
  }
  const verb = turn.deciding
    ? "überlegt"
    : board.phase === "ROLL"
      ? "würfelt"
      : "läuft";
  const text = `${nameOf(players, turn.figure)} ${verb}`;
  return { ...common, text, tone: "CALM" };
}

type Refusals = Partial<
  Record<DecisionKind, readonly [others: string, own: string]>
>;

/** What it means that somebody has said no. */
const refusals: Refusals = {
  TURF: ["lässt das Revier liegen", "lässt das Revier liegen"],
  EXTEND: ["baut nichts", "baust nichts"],
  SWAP: ["bleibt stehen", "bleibst stehen"],
  DUEL: ["kneift", "kneifst"],
  KIOSK: ["kauft nichts", "kaufst nichts"],
  ITEM: ["benutzt nichts", "benutzt nichts"],
};

const kioskTroubles = {
  BROKE: [
    "ist blank. Der Kiosk gibt nichts.",
    "bist blank. Der Kiosk gibt nichts.",
  ],
  HANDS_FULL: ["hat die Hände voll", "hast die Hände voll"],
  CLOSED: ["steht vorm Kiosk. Der ist zu.", "stehst vorm Kiosk. Der ist zu."],
} as const;

/** What comes of it from now on. Whatever explains itself has no such line. */
function explainEvent(
  event: BoardEvent,
  { you, rounds }: BoardView,
  players: readonly PlayerView[],
): string | undefined {
  const name = (figure: number) => nameOf(players, figure);
  switch (event.type) {
    case "TOLL_PAID":
      return event.owner === you
        ? "Das Revier gehört dir."
        : `Das Revier gehört ${name(event.owner)}.`;
    case "TURF_DEALT":
      return event.figure === you
        ? "Geschenkt! Wer drauftritt, zahlt dir Wegzoll."
        : `Wer drauftritt, zahlt ${name(event.figure)} Wegzoll.`;
    case "TURF_CLAIMED":
      return event.figure === you
        ? `${event.price} Kohle weg. Wer drauftritt, zahlt dir ab jetzt Wegzoll.`
        : `Wer drauftritt, zahlt ${name(event.figure)} ab jetzt Wegzoll.`;
    case "TURF_TAKEN_OVER":
      return event.figure === you
        ? `${event.price} Kohle weg. Der Wegzoll geht ab jetzt an dich.`
        : `Der Wegzoll geht ab jetzt an ${name(event.figure)}.`;
    case "TURF_EXTENDED":
      return "Hier kostet der Wegzoll jetzt das Doppelte.";
    case "SWAPPED": {
      const [figure, other] = [event.figure, event.other].map((one) =>
        one === you ? "Du" : name(one),
      );
      const [verb, otherVerb] = [event.figure, event.other].map((one) =>
        one === you ? "bist" : "ist",
      );
      return `${figure} ${verb} jetzt hier: ${areaOf(event.to)}. ${other} ${otherVerb} jetzt hier: ${areaOf(event.from)}.`;
    }
    case "ITEM_BOUGHT":
      return itemTexts[event.item].effect;
    case "THIRD_DIE_USED":
      return "Einer mehr zum Aussuchen.";
    case "TURF_LOCKED":
      return `${areaOf(event.pad)}: Bis Runde ${Math.min(rounds, event.until)} klaut das keiner, und der Wegzoll ist doppelt.`;
    case "TURF_BARRED":
      return "Nur mit Brecheisen ist da was zu holen.";
    case "CROWBAR_USED":
      return `Klauen ohne Aufpreis: ${event.saved} Kohle gespart.`;
    case "GLUE_FELT":
      return "Der Kleister von eben. Gewürfelt wird diesmal nicht.";
    case "CART_RIDDEN":
      return `Ohne Würfeln direkt hierhin: ${areaOf(event.to)}.`;
    case "GLUE_SPILLED":
      return event.other === you
        ? "In deinem nächsten Zug kommst du nur ein Feld weit."
        : `Im nächsten Zug geht für ${name(event.other)} nur ein Feld.`;
    case "CASH_STOLEN":
      return event.other === you
        ? "Aus deiner Tasche, vor allen Leuten."
        : undefined;
    case "SOAP_LAID":
      return "Wer als Nächstes hier drüberläuft, muss hier stehen bleiben.";
    case "SOAP_SLIPPED":
      return event.owner === you
        ? "Das war deine Seife!"
        : `Das war die Seife von ${name(event.owner)}.`;
    case "LOADED_DIE_USED":
      return "Der zeigt genau, was er soll.";
    case "BET_PLACED":
      return `Stimmt der Tipp fürs nächste Minispiel, gibt es ${rules.betPrize} Kohle.`;
    case "BET_LOST":
      return event.other === you
        ? "Auf dich gesetzt. Danke für nichts."
        : `Auf ${name(event.other)} gesetzt. War nichts.`;
    case "BET_WON":
      return event.other === you
        ? "Auf dich gesetzt. Gern geschehen."
        : `Auf ${name(event.other)} gesetzt. Riecher gehabt.`;
    case "TURFS_TRADED": {
      const other = event.other === you ? "Du" : name(event.other);
      const verb = event.other === you ? "bekommst" : "bekommt";
      return `Neu: ${areaOf(event.taken)}. ${other} ${verb} dafür: ${areaOf(event.given)}.`;
    }
    case "STEW_STARTED":
      return "Ein Minispiel in Teams, für alle.";
    case "DUEL_STARTED":
      return "Nur die beiden spielen. Der Verlierer zahlt.";
    case "ROUND_STARTED":
      return event.round === 1
        ? "So will es das Los. Danach geht es reihum."
        : undefined;
    case "MINIGAME_STARTED":
      return "Alle waren dran. Jetzt geht es um Kohle.";
    default:
      return undefined;
  }
}

/** Short enough to read it while looking at the scene. */
function describeEvent(
  event: BoardEvent,
  { you, rounds, order }: BoardView,
  players: readonly PlayerView[],
): Announcement | undefined {
  const name = (figure: number) => nameOf(players, figure);
  /** The same about somebody else and about this player. */
  const tell = (
    figure: number,
    others: string,
    own: string,
    options: { tone?: Tone; item?: ItemKind } = {},
  ): Announcement => ({
    text: figure === you ? `Du ${own}` : `${name(figure)} ${others}`,
    tone: "NEWS",
    figure,
    ...options,
  });
  switch (event.type) {
    case "ROUND_STARTED": {
      const [starter] = order;
      // Afterwards, everybody takes turns with that.
      if (event.round === 1 && starter !== undefined) {
        return tell(starter, "fängt an", "fängst an", {
          tone: starter === you ? "OWN" : "NEWS",
        });
      }
      return { text: `Runde ${event.round} von ${rounds}`, tone: "NEWS" };
    }
    case "TURF_DEALT":
      return {
        text:
          event.figure === you
            ? `Dein erstes Revier: ${areaOf(event.pad)}!`
            : `Revier für ${name(event.figure)}: ${areaOf(event.pad)}`,
        tone: event.figure === you ? "OWN" : "NEWS",
        figure: event.figure,
      };
    case "TURN_STARTED":
      return event.figure === you
        ? { text: "Du bist dran!", tone: "OWN", figure: you }
        : tell(event.figure, "ist dran", "", { tone: "CALM" });
    case "PICKED":
      return tell(
        event.figure,
        `nimmt die ${event.die}`,
        `nimmst die ${event.die}`,
        { tone: event.figure === you ? "OWN" : "CALM" },
      );
    case "DECIDED":
    case "PASSED": {
      if (event.type === "DECIDED") {
        if (event.kind === "WAY") return undefined;
        // What comes of it has a line of its own.
        if (event.choice !== "PASS") {
          const isPurchase = ["KIOSK", "TURF", "EXTEND"].includes(event.kind);
          return tell(
            event.figure,
            isPurchase ? "greift zu" : "hat gewählt",
            isPurchase ? "greifst zu" : "hast gewählt",
            { tone: event.figure === you ? "OWN" : "CALM" },
          );
        }
      }
      const [others, own] = refusals[event.kind] ?? [
        "lässt es bleiben",
        "lässt es bleiben",
      ];
      return tell(event.figure, others, own);
    }
    case "TOLL_PAID": {
      const { figure, owner, amount } = event;
      const to = owner === you ? "dir" : name(owner);
      return amount > 0
        ? tell(
            figure,
            `zahlt ${to} ${amount} Wegzoll`,
            `zahlst ${to} ${amount} Wegzoll`,
          )
        : tell(
            figure,
            `ist blank. Kein Wegzoll für ${owner === you ? "dich" : to}.`,
            `bist blank. Kein Wegzoll für ${to}.`,
          );
    }
    case "CASH_FOUND":
      return tell(
        event.figure,
        `findet ${event.amount} Kohle`,
        `findest ${event.amount} Kohle`,
      );
    case "TURF_CLAIMED":
      return tell(
        event.figure,
        "krallt sich ein Revier",
        "krallst dir ein Revier",
      );
    case "TURF_TAKEN_OVER": {
      const { figure, previousOwner } = event;
      const isRobbed = previousOwner === you;
      return tell(
        figure,
        isRobbed
          ? "klaut dein Revier!"
          : `klaut ein Revier von ${name(previousOwner)}!`,
        `klaust ein Revier von ${name(previousOwner)}!`,
        { tone: "LOUD" },
      );
    }
    case "TURF_EXTENDED":
      return tell(event.figure, "baut einen Wachturm", "baust einen Wachturm");
    case "OWN_TURF_VISITED":
      return tell(
        event.figure,
        "steht im eigenen Revier",
        "stehst im eigenen Revier",
      );
    case "TURF_TOO_EXPENSIVE":
      return {
        text: `Revier kostet ${event.price} Kohle. Zu teuer!`,
        tone: "NEWS",
        figure: event.figure,
      };
    case "TURF_BARRED":
      return {
        text: `Schloss dran! Kein Revier für ${event.figure === you ? "dich" : name(event.figure)}.`,
        tone: "NEWS",
        figure: event.figure,
      };
    case "SWAPPED": {
      const other = event.other === you ? "dir" : name(event.other);
      return tell(
        event.figure,
        `tauscht den Platz mit ${other}!`,
        `tauschst den Platz mit ${other}!`,
        { tone: "LOUD" },
      );
    }
    case "TRAPPED":
      return {
        text: `Falle! Endstation ${areaOf(event.to)} für ${event.figure === you ? "dich" : name(event.figure)}.`,
        tone: "LOUD",
        figure: event.figure,
      };
    case "ITEM_BOUGHT": {
      const { item } = event;
      const { name: label } = itemTexts[item];
      return tell(event.figure, `kauft: ${label}`, `kaufst: ${label}`, {
        item,
      });
    }
    case "KIOSK_USELESS": {
      const [others, own] = kioskTroubles[event.reason];
      return tell(event.figure, others, own);
    }
    case "THIRD_DIE_USED":
      return tell(event.figure, "nimmt drei Würfel", "nimmst drei Würfel", {
        item: "THIRD_DIE",
      });
    case "TURF_LOCKED":
      return tell(
        event.figure,
        "sperrt ein Revier ab",
        "sperrst dein Revier ab",
        { item: "PADLOCK" },
      );
    case "CROWBAR_USED":
      return event.hasBrokenLock
        ? tell(event.figure, "knackt das Schloss", "knackst das Schloss", {
            item: "CROWBAR",
          })
        : tell(
            event.figure,
            "setzt das Brecheisen an",
            "setzt das Brecheisen an",
            { item: "CROWBAR" },
          );
    case "CART_RIDDEN":
      return tell(event.figure, "lässt sich karren", "lässt dich karren", {
        item: "HAND_CART",
      });
    case "GLUE_SPILLED": {
      const other = event.other === you ? "dich" : name(event.other);
      return tell(
        event.figure,
        `klebt ${other} fest!`,
        `klebst ${other} fest!`,
        { item: "GLUE", tone: "LOUD" },
      );
    }
    case "GLUE_FELT":
      return tell(
        event.figure,
        "klebt fest. Nur ein Feld!",
        "klebst fest. Nur ein Feld!",
        { item: "GLUE" },
      );
    case "LONG_FINGERS_USED": {
      const other = event.other === you ? "dir" : name(event.other);
      return tell(
        event.figure,
        `greift ${other} in die Tasche`,
        `greifst ${other} in die Tasche`,
        { item: "LONG_FINGERS", tone: "LOUD" },
      );
    }
    case "CASH_STOLEN": {
      const other = event.other === you ? "dir" : name(event.other);
      return tell(
        event.figure,
        `klaut ${other} ${event.amount} Kohle!`,
        `klaust ${other} ${event.amount} Kohle!`,
        { item: "LONG_FINGERS", tone: "LOUD" },
      );
    }
    case "SOAP_LAID":
      return tell(event.figure, "lässt Seife liegen", "lässt Seife liegen", {
        item: "SOAP",
      });
    case "SOAP_SLIPPED":
      return tell(
        event.figure,
        "rutscht aus. Endstation!",
        "rutschst aus. Endstation!",
        { item: "SOAP", tone: "LOUD" },
      );
    case "LOADED_DIE_USED":
      return tell(event.figure, "würfelt gezinkt", "würfelst gezinkt", {
        item: "LOADED_DIE",
      });
    case "BET_PLACED": {
      const { figure, other } = event;
      const [favourite, own] =
        figure === other
          ? ["sich selbst", "dich selbst"]
          : [other === you ? "dich" : name(other), name(other)];
      return tell(figure, `wettet auf ${favourite}`, `wettest auf ${own}`, {
        item: "BETTING_SLIP",
      });
    }
    case "BET_WON":
      return tell(
        event.figure,
        `gewinnt die Wette: ${event.amount} Kohle!`,
        `gewinnst die Wette: ${event.amount} Kohle!`,
        { item: "BETTING_SLIP" },
      );
    case "BET_LOST":
      return tell(event.figure, "verliert die Wette", "verlierst die Wette", {
        item: "BETTING_SLIP",
      });
    case "TURFS_TRADED": {
      const other = event.other === you ? "dir" : name(event.other);
      return tell(
        event.figure,
        `tauscht ein Revier mit ${other}!`,
        `tauschst ein Revier mit ${other}!`,
        { item: "MOVING_VAN", tone: "LOUD" },
      );
    }
    case "STEW_STARTED":
      return {
        text: "Eintopf! Alle rein, sofort!",
        tone: "LOUD",
        figure: event.figure,
      };
    case "STEW_LEFTOVERS":
      return tell(
        event.figure,
        `kratzt ${event.amount} Kohle aus dem Topf`,
        `kratzt ${event.amount} Kohle aus dem Topf`,
      );
    case "DUEL_STARTED": {
      const { challenger, opponent } = event;
      const [one, other] = [challenger, opponent].map((figure) =>
        figure === you ? "dich" : name(figure),
      );
      return {
        text:
          challenger === you
            ? `Duell! Du gegen ${other}!`
            : `Duell! ${one} gegen ${other}!`,
        tone: "LOUD",
      };
    }
    case "DUEL_WON": {
      const { winner, loser, amount } = event;
      const from = loser === you ? "dir" : name(loser);
      return amount > 0
        ? tell(
            winner,
            `kriegt ${amount} Kohle von ${from}`,
            `kriegst ${amount} Kohle von ${from}`,
          )
        : tell(
            winner,
            "gewinnt. Zu holen gibt es nichts.",
            "gewinnst. Zu holen gibt es nichts.",
          );
    }
    case "DUEL_DRAWN":
      return { text: "Unentschieden. Keiner zahlt.", tone: "NEWS" };
    case "MINIGAME_STARTED":
      return { text: "Alle antreten! Minispiel!", tone: "LOUD" };
    default:
      return undefined;
  }
}
