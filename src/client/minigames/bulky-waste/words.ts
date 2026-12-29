import type { JunkKind } from "../../../shared/minigames/bulky-waste.ts";

interface JunkWords {
  /** What it sounds like, on paper. */
  readonly noise: string;
  /** Where somebody is afterwards. */
  readonly place: string;
  /** Where somebody was shoved. */
  readonly goal: string;
}

export const junkWords: Readonly<Record<JunkKind, JunkWords>> = {
  PIANO: { noise: "Plong!", place: "unterm Klavier", goal: "unters Klavier" },
  FRIDGE: {
    noise: "Rums!",
    place: "unterm Kühlschrank",
    goal: "untern Kühlschrank",
  },
  TUB: { noise: "Dong!", place: "unter der Wanne", goal: "unter die Wanne" },
  DIAPERS: {
    noise: "Igitt!",
    place: "voll Windeln",
    goal: "in die vollen Windeln",
  },
  WARDROBE: {
    noise: "Krach!",
    place: "unterm Schrank",
    goal: "untern Schrank",
  },
};
