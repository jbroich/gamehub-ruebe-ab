import type {
  Deed,
  LastOrderDetails,
} from "../../../shared/minigames/last-order.ts";
import type { Happening } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { ingredientNames } from "./words.ts";

/** Tells every deed once, as soon as this page knows about it. */
export function createHappeningFinder(
  read: () => LastOrderDetails,
): (moment: Moment) => readonly Happening[] {
  let told = read().deeds.at(-1)?.id ?? -1;
  let known = read().thefts;
  return ({ phase }) => {
    const { deeds, thefts } = read();
    const news = deeds.filter(({ id }) => id > told);
    told = news.at(-1)?.id ?? told;
    // Whoever is about to be robbed can still do something about it.
    const warnings = thefts.flatMap((theft, thief): Happening[] => {
      const isNew = theft && theft.victim !== known[thief]?.victim;
      if (!isNew) return [];
      return [{ kind: "WARN", position: theft.victim, text: "Diebe!" }];
    });
    known = thefts;
    if (phase !== "PLAYING") return [];
    return [...news.flatMap(describeDeed), ...warnings];
  };
}

function describeDeed({ what, by, kind, victim }: Deed): Happening[] {
  const name = ingredientNames[kind] ?? "";
  switch (what) {
    case "TAKE":
    case "PICK":
      return [{ kind: "TAKE", position: by, text: name }];
    case "STEAL":
      return [
        { kind: "TAKE", position: by, text: `${name}!` },
        ...(victim === undefined
          ? []
          : [{ kind: "LOSE", position: victim, text: "Geklaut!" } as const]),
      ];
    case "DROP":
      return [{ kind: "LOSE", position: by, text: "Hoppla" }];
    case "BRING":
      return [{ kind: "BRING", position: by }];
    case "FINISH":
      // The score says that already.
      return [];
  }
}
