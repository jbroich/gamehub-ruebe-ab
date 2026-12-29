import {
  type AwardKind,
  type ItemKind,
  itemKinds,
  rules,
} from "../shared/board.ts";

/** Who runs the kiosk in every area. A shady radish. */
export const kioskName = "Rettichs Restposten";

/** What everything is called, and what it does in at most six words. */
export const itemTexts: Readonly<
  Record<ItemKind, { name: string; effect: string }>
> = {
  THIRD_DIE: { name: "Dritter Würfel", effect: "Drei Würfel zur Auswahl" },
  PADLOCK: {
    name: "Vorhängeschloss",
    effect: `${["Null", "Eine", "Zwei", "Drei", "Vier"][rules.padlockRounds]} Runden sicher, doppelter Wegzoll`,
  },
  CROWBAR: {
    name: "Brecheisen",
    effect: "Übernahme ohne Aufpreis, knackt auch Schlösser",
  },
  HAND_CART: {
    name: "Sackkarre",
    effect: "Karrt dich direkt zu einem Revier",
  },
  GLUE: { name: "Kleister", effect: "Einer kommt nur ein Feld weit" },
  LONG_FINGERS: {
    name: "Lange Finger",
    effect: `Klaut jemandem bis zu ${rules.loot} Kohle`,
  },
  SOAP: {
    name: "Schmierseife",
    effect: "Wer drüberläuft, rutscht aus und stoppt",
  },
  LOADED_DIE: {
    name: "Gezinkter Würfel",
    effect: "Du bestimmst, was er zeigt",
  },
  BETTING_SLIP: {
    name: "Wettschein",
    effect: `Minispiel-Sieger tippen, ${rules.betPrize} Kohle gewinnen`,
  },
  MOVING_VAN: {
    name: "Umzugswagen",
    effect: "Tauscht dein Revier gegen ein fremdes",
  },
};

/** The titles of the awards, and for what somebody gets them. */
export const awardTexts: Readonly<
  Record<
    AwardKind,
    {
      title: string;
      reason: string;
      /** What is counted, one of it and several. */
      units: readonly [one: string, several: string];
      /** The same as the heading of a list. */
      label: string;
    }
  >
> = {
  MINIGAMES_WON: {
    title: "Streber des Abends",
    reason: "Die meisten Minispiele gewonnen",
    units: ["Sieg", "Siege"],
    label: "Siege",
  },
  TRAPS: {
    title: "Fallobst",
    reason: "Am öftesten in die Falle getappt",
    units: ["Falle", "Fallen"],
    label: "Fallen",
  },
  TOLL_PAID: {
    title: "Melkkuh",
    reason: "Am meisten Wegzoll geblecht",
    units: ["Kohle", "Kohle"],
    label: "Kohle Wegzoll",
  },
  DUELS: {
    title: "Krawallgemüse",
    reason: "Die meisten Duelle",
    units: ["Duell", "Duelle"],
    label: "Duelle",
  },
  STEPS: {
    title: "Wanderpokal",
    reason: "Am weitesten gelatscht",
    units: ["Feld", "Felder"],
    label: "Felder",
  },
  KIOSK_CASH: {
    title: "Stammkunde",
    reason: `Am meisten Kohle bei ${kioskName} gelassen`,
    units: ["Kohle", "Kohle"],
    label: "Kohle am Kiosk",
  },
};

/** "1 Falle", but "2 Fallen" */
export function countAs(award: AwardKind, count: number): string {
  const [one, several] = awardTexts[award].units;
  return `${count} ${count === 1 ? one : several}`;
}

/** The item that an option of `KIOSK` or `ITEM` is about. */
export function itemBehind(option: number): ItemKind {
  const item = itemKinds[option];
  if (!item) throw new Error(`There is no item ${option}`);
  return item;
}
