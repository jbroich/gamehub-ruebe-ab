import {
  rules,
  type BoardView,
  type Choice,
  type Decision,
  type DecisionKind,
  type ItemKind,
} from "../shared/board.ts";
import { district, type PadKind } from "../shared/map.ts";
import type { PlayerView } from "../shared/messages.ts";
import { itemBehind, itemTexts, kioskName } from "./items.ts";
import { areaOf, nameOf } from "./news.ts";

/** Whether the options are figures, and not anything that lies on the board. */
export function isAboutSomebody(kind: DecisionKind): boolean {
  return ["SWAP", "DUEL", "GLUE", "LONG_FINGERS", "BETTING_SLIP"].includes(
    kind,
  );
}

export interface Question {
  title: string;
  options: {
    choice: Choice;
    label: string;
    detail?: string;
    /** What the option looks like, if it is about an item. */
    item?: ItemKind;
    /** On what kinds of pads the walk may end, if it is about a walk. */
    pads?: readonly PadKind[];
  }[];
  /** What happens to whoever does not answer in time. */
  warning: string;
}

export const padNames: Record<PadKind, string> = {
  CASH: "Kohle",
  TURF: "Revier",
  DUEL: "Duell",
  STEW: "Eintopf",
  SWAP: "Tausch",
  TRAP: "Falle",
  KIOSK: "Kiosk",
  START: "Start",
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
  const isPassing = (board.turn?.stepsLeft ?? 0) > 0;
  /** What may come of a die, including what is for sale on the way. */
  const describeWalk = (die: number) =>
    listStops(board, players, findStops([own?.pad ?? 0], 1), die - 1);
  const findWalkKinds = (die: number) =>
    findKinds(findWalkEnds(own?.pad ?? 0, die, board.soaps));
  const towerWorth = "Zählt doppelt, Wegzoll auch";
  /** `PASS` is always the last option, if it is one at all. */
  const describe = (
    pass: string,
    label: (option: number) => string,
    detail?: (option: number) => string,
    padsOf?: (option: number) => readonly PadKind[],
  ) =>
    decision.options.map((choice) =>
      typeof choice !== "number"
        ? { choice, label: pass }
        : {
            choice,
            label: label(choice),
            ...(detail && { detail: detail(choice) }),
            ...(padsOf && { pads: padsOf(choice) }),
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
          describeWalk,
          findWalkKinds,
        ),
        warning: `Wer pennt, kriegt die ${fallback}.`,
      };
    case "WAY":
      return {
        title: "Wo lang?",
        options: describe(
          "",
          nameWay,
          (pad) =>
            listStops(board, players, [pad], (board.turn?.stepsLeft ?? 1) - 1),
          (pad) =>
            findKinds(
              findStops([pad], (board.turn?.stepsLeft ?? 1) - 1, board.soaps),
            ),
        ),
        warning: `Wer pennt, läuft so: ${nameWay(fallback)}.`,
      };
    case "TURF": {
      const turf = board.turfs.find(({ pad }) => pad === own?.pad);
      const hasCrowbar = turf && own?.items?.includes("CROWBAR");
      const { credit = 0 } = decision;
      const details = [
        credit > 0 && `${credit} Wegzoll schon abgezogen`,
        turf?.isExtended && "Wachturm inklusive, zählt doppelt",
      ].filter(Boolean);
      const label = turf
        ? `Weg da, ${price} Kohle!${hasCrowbar ? " (Brecheisen)" : ""}`
        : `Her damit für ${price} Kohle`;
      return {
        title: turf
          ? `Das Revier gehört ${nameOf(players, turf.owner)}. Abnehmen?`
          : "Das Revier ist frei. Krallen?",
        options: decision.options.map((choice) =>
          choice === "PASS"
            ? { choice, label: isPassing ? "Weiter" : "Lass stecken" }
            : choice === "WITH_TOWER"
              ? {
                  choice,
                  label: `Mit Turm, ${price + rules.extensionPrice} Kohle`,
                  detail: towerWorth,
                }
              : {
                  choice,
                  label,
                  ...(details.length > 0 && { detail: details.join(". ") }),
                },
        ),
        warning: isPassing
          ? "Wer pennt, läuft weiter."
          : "Wer pennt, geht leer aus.",
      };
    }
    case "EXTEND":
      return {
        title: "Dein Revier. Wachturm drauf?",
        options: describe(
          isPassing ? "Weiter" : "Reicht so",
          () => `Ausbauen für ${price} Kohle`,
          () => towerWorth,
        ),
        warning: isPassing
          ? "Wer pennt, läuft weiter."
          : "Wer pennt, baut nichts.",
      };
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
          if (turf?.owner === board.you) {
            return `deins, Wachturm für ${rules.extensionPrice} Kohle`;
          }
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
            `latscht dann auf: ${listStops(board, players, findStops([board.figures[figure]?.pad ?? 0], 1), 0)}`,
        ),
        warning: "Wer pennt, behält den Kleister.",
      };
    case "LONG_FINGERS":
      return {
        title: `Wem klaust du ${rules.loot} Kohle?`,
        options: describe(
          "Doch nicht",
          (figure) => nameOf(players, figure),
          (figure) => `hat ${board.figures[figure]?.cash ?? 0} Kohle`,
        ),
        warning: "Wer pennt, bleibt ehrlich.",
      };
    case "LOADED_DIE":
      return {
        title: "Was soll der Würfel zeigen?",
        options: describe(
          "Doch nicht",
          (die) => `Die ${die}`,
          describeWalk,
          findWalkKinds,
        ),
        warning: "Wer pennt, würfelt ehrlich.",
      };
    case "BETTING_SLIP":
      return {
        title: `Wer gewinnt das nächste Minispiel? Es gibt ${rules.betPrize} Kohle.`,
        options: describe("Doch nicht", (figure) =>
          figure === board.you ? "Ich, wer sonst?" : nameOf(players, figure)),
        warning: "Wer pennt, behält den Schein.",
      };
    case "MOVING_VAN":
      return {
        title: "Welches Revier sackst du ein?",
        options: describe("Doch nicht", areaOf, (pad) => {
          const turf = board.turfs.find((one) => one.pad === pad);
          return `gehört ${nameOf(players, turf?.owner ?? -1)}`;
        }),
        warning: "Wer pennt, zieht nicht um.",
      };
    case "VAN_LOAD":
      return {
        title: "Welches gibst du dafür her?",
        options: describe("Doch nicht", areaOf),
        warning: "Wer pennt, behält alles.",
      };
  }
}

/**
 * Where a walk may end. More than one place if a fork is on the way.
 * @param soaps Nobody gets any further from there.
 */
export function findStops(
  pads: readonly number[],
  steps: number,
  soaps: readonly number[] = [],
): number[] {
  let stops = [...pads];
  for (let step = 0; step < steps; step++) {
    const next = stops.flatMap((pad) =>
      soaps.includes(pad)
        ? pad
        : (district[pad]?.next ?? []).map(({ to }) => to),
    );
    stops = [...new Set(next)];
  }
  return stops;
}

/** The same from a certain pad on. Soap below the own feet does nothing. */
export function findWalkEnds(
  from: number,
  steps: number,
  soaps?: readonly number[],
): number[] {
  return findStops(findStops([from], 1), steps - 1, soaps);
}

function findKinds(stops: readonly number[]): PadKind[] {
  return [...new Set(stops.flatMap((pad) => district[pad]?.kind ?? []))];
}

/** Says whose it is, without knowing who reads it. */
function describeTurf(
  { turfs, you }: BoardView,
  players: readonly PlayerView[],
  pad: number,
): string {
  const owner = turfs.find((turf) => turf.pad === pad)?.owner;
  if (owner === undefined) return "freies Revier";
  return owner === you
    ? "eigenes Revier"
    : `Revier von ${nameOf(players, owner)}`;
}

/**
 * What may be at the end of a walk, and which turf is for sale on the way.
 * @param pads The first pad of the walk, on every way it may take.
 * @param steps How many follow after that.
 */
function listStops(
  board: BoardView,
  players: readonly PlayerView[],
  pads: readonly number[],
  steps: number,
): string {
  const { soaps = [] } = board;
  const describe = (pad: number) => {
    const name = describePad(pad);
    return soaps.includes(pad) ? `${name} (Seife!)` : name;
  };
  const describePad = (pad: number) => {
    const kind = district[pad]?.kind ?? "CASH";
    if (kind === "TURF") return describeTurf(board, players, pad);
    return kind === "STEW" && board.isStewEaten
      ? "Eintopf (leer)"
      : padNames[kind];
  };
  const list = (stops: readonly number[]) =>
    [...new Set(stops.map(describe))].join(" oder ");
  const end = list(findStops(pads, steps, soaps));
  const passed = Array.from({ length: steps }, (_, step) =>
    findStops(pads, step, soaps),
  )
    .flat()
    .filter(
      (pad) =>
        // That is where the walk ends, not something on the way.
        !soaps.includes(pad) &&
        district[pad]?.kind === "TURF" &&
        board.turfs.every(
          (turf) => turf.pad !== pad || turf.owner !== board.you,
        ),
    );
  // Hardly anybody expects that they may buy it without stopping there.
  return passed.length > 0 ? `${end}, davor ${list(passed)}` : end;
}
