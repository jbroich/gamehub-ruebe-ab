import {
  counterfeit as rules,
  type CounterfeitDetails,
  type CounterfeitSecrets,
  createSeatedPawns,
  type Flaw,
} from "../../../shared/minigames/counterfeit.ts";
import type { Minigame } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { Desk } from "./desk.ts";
import { createFlatCounterfeit } from "./flat-picture.ts";

export const counterfeit: Minigame = {
  title: "Falschgeld",
  motto: "Trenn echte von gefälschten Scheinen",
  explanation: `So wie der hier sieht ein echter Schein aus. Jede Fälschung hat genau einen Fehler, Dreck und Knicke zählen nicht. Bei falscher Wahl platzt dir ein Farbbeutel ins Gesicht, und das dauert. Sei schneller als die anderen: Wer zuerst ${rules.goal} richtig hat, gewinnt.`,
  keys: [
    { keys: "A oder ←", meaning: "Falsch. Ab ins Feuer damit" },
    { keys: "D oder →", meaning: "Echt. Ab in den Koffer damit" },
  ],
  verdicts: { winner: "Bankreif", others: "Pleite" },

  /** Nobody ever has to leave the table. */
  describeExit: () => "",

  start(details, _, privateDetails) {
    const desk = new Desk(
      details as CounterfeitDetails,
      privateDetails as CounterfeitSecrets | undefined,
    );
    return {
      move: desk.move,
      waitingPawns: createSeatedPawns((details as CounterfeitDetails).places),
      update: (news, secrets) =>
        desk.update(
          news as CounterfeitDetails,
          secrets as CounterfeitSecrets | undefined,
        ),
      readMeter: () => ({
        value: String(desk.counts[desk.own] ?? Math.max(...desk.counts)),
        caption: `von ${rules.goal} Scheinen`,
      }),
      describePawn: (position, moment) => describePawn(desk, position, moment),
      tellNews: (moment) => tellMistake(desk, moment),
      async loadScenery() {
        const { buildCounterfeitScenery, fieldOfView } =
          await import("../../scene/counterfeit/counterfeit-scenery.ts");
        return { build: buildCounterfeitScenery(desk), fieldOfView };
      },
      flatPicture: createFlatCounterfeit(desk),
    };
  },
};

function describePawn(
  desk: Desk,
  position: number,
  { phase, pawns, winners }: Moment,
): string {
  const count = desk.counts[position] ?? 0;
  if (phase === "EXPLAINING") return "poliert die Lupe";
  if (phase === "RANKING") {
    if (winners.includes(position)) return "stinkreich";
    return count === 1 ? "1 Schein" : `${count} Scheine`;
  }
  const isPaying = (pawns[position]?.staggerSteps ?? 0) > 0;
  return isPaying ? "voller Farbe" : `${count} von ${rules.goal}`;
}

const mistakes: Readonly<Record<Flaw, string>> = {
  TONGUE: "Der streckt dir die Zunge raus.",
  SEAL: "Das Siegel war ein Stern.",
  MOUSTACHE: "Der Schnurrbart hing runter.",
  STRIP: "Da war gar kein Streifen.",
  NUMBER: "Unten rechts stand 50.",
  MONOCLE: "Das Monokel saß links.",
  NAME: "Da stand KOLHE.",
  WORD: "Da stand ZWANZICH.",
};

/** Whoever learns from a mistake makes another one next time. */
function tellMistake(desk: Desk, { phase, pawns }: Moment): string {
  const isPaying = (pawns[desk.own]?.staggerSteps ?? 0) > 0;
  if (phase !== "PLAYING" || !isPaying) return "";
  const flaw = desk.lastNote?.flaw;
  return flaw ? `Falsch! ${mistakes[flaw]}` : "Falsch! Der war echt.";
}
