import { rules } from "../shared/board.ts";
import { district, type PadKind } from "../shared/map.ts";

/** What happens on every kind of pad, in as few words as possible. */
export const padEffects: Record<PadKind, string> = {
  TURF: `Für ${rules.turfPrice} Kohle deins, auch im Vorbeilaufen. Wer drauftritt, zahlt dir Wegzoll.`,
  CASH: `${rules.cashPadGain} Kohle, einfach so.`,
  KIOSK: "Fiese Sachen kaufen.",
  STEW: "Alle rein! Sofort ein Spiel mit Teams.",
  DUEL: `Einen rauspicken. Es geht um ${rules.duelStake} Kohle.`,
  SWAP: "Platz tauschen, mit wem du willst.",
  TRAP: "Ab ans andere Ende der Karte.",
};

/** Every kind the map really has. The most important one comes first. */
export const usedPadKinds: readonly PadKind[] = (
  Object.keys(padEffects) as PadKind[]
).filter((kind) => district.some((pad) => pad.kind === kind));
