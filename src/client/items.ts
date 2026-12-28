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
};

/** The titles of the awards, and for what somebody gets them. */
export const awardTexts: Readonly<
  Record<AwardKind, { title: string; reason: string; unit: string }>
> = {
  MINIGAMES_WON: {
    title: "Streber des Abends",
    reason: "Die meisten Minispiele gewonnen",
    unit: "Siege",
  },
  TRAPS: {
    title: "Fallobst",
    reason: "Am öftesten in die Falle getappt",
    unit: "Fallen",
  },
  TOLL_PAID: {
    title: "Melkkuh",
    reason: "Am meisten Wegzoll geblecht",
    unit: "Kohle Zoll",
  },
  DUELS: {
    title: "Krawallgemüse",
    reason: "Die meisten Duelle",
    unit: "Duelle",
  },
  STEPS: {
    title: "Wanderpokal",
    reason: "Am weitesten gelatscht",
    unit: "Felder",
  },
  KIOSK_CASH: {
    title: "Stammkunde",
    reason: `Am meisten Kohle bei ${kioskName} gelassen`,
    unit: "Kohle am Kiosk",
  },
};

/** The item that an option of `KIOSK` or `ITEM` is about. */
export function itemBehind(option: number): ItemKind {
  const item = itemKinds[option];
  if (!item) throw new Error(`There is no item ${option}`);
  return item;
}
