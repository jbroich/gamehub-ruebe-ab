import {
  rules,
  type BoardView,
  type Choice,
  type Decision,
  type ItemKind,
} from "../shared/board.ts";
import { district, type PadKind } from "../shared/map.ts";
import type { PlayerView } from "../shared/messages.ts";
import { itemBehind, itemTexts, kioskName } from "./items.ts";
import { areaOf, nameOf } from "./news.ts";

export interface Question {
  title: string;
  options: {
    choice: Choice;
    label: string;
    detail?: string;
    /** What the option looks like, if it is about an item. */
    item?: ItemKind;
  }[];
  /** What happens to whoever does not answer in time. */
  warning: string;
}

const padNames: Record<PadKind, string> = {
  CASH: "Kohle",
  TURF: "Revier",
  DUEL: "Duell",
  SWAP: "Tausch",
  TRAP: "Falle",
  KIOSK: "Kiosk",
};

/** Puts a decision into words, with everything the player needs to know. */
export function askPlayer(
  decision: Decision,
  board: BoardView,
  players: readonly PlayerView[],
): Question {
  const { kind, fallback, price = 0 } = decision;
  const own = board.figures[board.you];
  const ways = district[own?.pad ?? 0]?.next ?? [];
  const nameWay = (pad: Choice) =>
    ways.find(({ to }) => to === pad)?.label ?? "Weiter";
  const nothing = "Wer pennt, geht leer aus.";
  /** `PASS` is always the last option, if it is one at all. */
  const describe = (
    pass: string,
    label: (option: number) => string,
    detail?: (option: number) => string,
  ) =>
    decision.options.map((choice) =>
      choice === "PASS"
        ? { choice, label: pass }
        : {
            choice,
            label: label(choice),
            ...(detail && { detail: detail(choice) }),
            ...((kind === "KIOSK" || kind === "ITEM") && {
              item: itemBehind(choice),
            }),
          },
    );

  switch (kind) {
    case "DIE":
      return {
        title: "Welcher Würfel darf es sein?",
        options: describe(
          "",
          (die) => `Die ${die}`,
          (die) => listStops([own?.pad ?? 0], die),
        ),
        warning: `Wer pennt, kriegt die ${fallback}.`,
      };
    case "WAY":
      return {
        title: "Wo lang?",
        options: describe("", nameWay, (pad) =>
          listStops([pad], (board.turn?.stepsLeft ?? 1) - 1),
        ),
        warning: `Wer pennt, läuft so: ${nameWay(fallback)}.`,
      };
    case "TURF": {
      const owner = board.turfs.find(({ pad }) => pad === own?.pad)?.owner;
      const isFree = owner === undefined;
      const hasCrowbar = !isFree && own?.items?.includes("CROWBAR");
      return {
        title: isFree
          ? "Das Revier ist frei. Krallen?"
          : `Das Revier gehört ${nameOf(players, owner)}. Abnehmen?`,
        options: describe("Lass stecken", () =>
          isFree
            ? `Her damit für ${price} Kohle`
            : `Weg da, ${price} Kohle!${hasCrowbar ? " (Brecheisen)" : ""}`),
        warning: nothing,
      };
    }
    case "SWAP":
      return {
        title: "Mit wem tauschst du den Platz?",
        options: describe(
          "Ich bleib hier",
          (figure) => nameOf(players, figure),
          (figure) => areaOf(board.figures[figure]?.pad ?? 0),
        ),
        warning: "Wer pennt, bleibt stehen.",
      };
    case "DUEL":
      return {
        title: `Wen nimmst du dir vor? Es geht um ${rules.duelStake} Kohle.`,
        options: describe(
          "Heute nicht",
          (figure) => nameOf(players, figure),
          (figure) => `hat ${board.figures[figure]?.cash ?? 0} Kohle`,
        ),
        warning: "Wer pennt, kneift.",
      };
    case "KIOSK":
      return {
        title: `${kioskName}. Was darf es sein?`,
        options: describe(
          "Nur gucken",
          (option) => {
            const item = itemBehind(option);
            return `${itemTexts[item].name}, ${rules.itemPrices[item]}\u00a0Kohle`;
          },
          (option) => itemTexts[itemBehind(option)].effect,
        ),
        warning: "Wer pennt, geht mit leeren Händen.",
      };
    case "ITEM":
      return {
        title: "Willst du was benutzen?",
        options: describe(
          "Nö, würfeln",
          (option) => itemTexts[itemBehind(option)].name,
          (option) => itemTexts[itemBehind(option)].effect,
        ),
        warning: "Wer pennt, würfelt einfach.",
      };
    case "PADLOCK":
      return {
        title: "Welches Revier sperrst du ab?",
        options: describe("Doch nicht", areaOf, (pad) => {
          const turf = board.turfs.find((one) => one.pad === pad);
          return `sonst weg für ${turf?.takeoverPrice ?? 0} Kohle`;
        }),
        warning: "Wer pennt, behält das Schloss.",
      };
    case "HAND_CART": {
      const hasCrowbar = own?.items?.includes("CROWBAR");
      const saved = hasCrowbar ? rules.takeoverSurcharge : 0;
      return {
        title: "Wohin mit der Karre?",
        options: describe("Doch nicht", areaOf, (pad) => {
          const turf = board.turfs.find((one) => one.pad === pad);
          return turf
            ? `gehört ${nameOf(players, turf.owner)}, ${turf.takeoverPrice - saved} Kohle`
            : `frei, ${rules.turfPrice} Kohle`;
        }),
        warning: "Wer pennt, läuft selber.",
      };
    }
    case "GLUE":
      return {
        title: "Wem klebst du die Füße fest?",
        options: describe(
          "Doch nicht",
          (figure) => nameOf(players, figure),
          (figure) =>
            `latscht dann auf: ${listStops([board.figures[figure]?.pad ?? 0], 1)}`,
        ),
        warning: "Wer pennt, behält den Kleister.",
      };
  }
}

/** Where a walk may end. More than one place if a fork is on the way. */
export function findStops(pads: readonly number[], steps: number): number[] {
  let stops = [...pads];
  for (let step = 0; step < steps; step++) {
    const next = stops.flatMap((pad) => district[pad]?.next ?? []);
    stops = [...new Set(next.map(({ to }) => to))];
  }
  return stops;
}

function listStops(pads: readonly number[], steps: number): string {
  const kinds = findStops(pads, steps).flatMap(
    (pad) => district[pad]?.kind ?? [],
  );
  return [...new Set(kinds.map((kind) => padNames[kind]))].join(" oder ");
}
