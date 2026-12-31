import {
  counterfeit as rules,
  type CounterfeitDetails,
  type CounterfeitSecrets,
  createSeatedPawns,
  type Flaw,
} from "../../../shared/minigames/counterfeit.ts";
import type { Pawn } from "../../../shared/movement.ts";
import type { Happening, Minigame } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { demo } from "./demo.ts";
import { Desk } from "./desk.ts";
import { createFlatCounterfeit } from "./flat-picture.ts";

export const counterfeit: Minigame = {
  title: "Falschgeld",
  motto: "Trenn echte von gefälschten Scheinen",
  goal: `Sortier als Erster ${rules.goal} Scheine richtig.`,
  demo,
  roomForCaption: 0.14,
  explanation:
    "Jede Fälschung hat genau einen Fehler. Dreck und Knicke zählen nicht.",
  keys: [
    { keys: "A oder ←", meaning: "Falsch, ins Feuer" },
    { keys: "D oder →", meaning: "Echt, in den Koffer" },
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
      readScore: (position) => ({
        value: desk.counts[position] ?? 0,
        goal: rules.goal,
      }),
      findHappenings: tellBags,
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

const isPaying = (pawn: Pawn | undefined) => (pawn?.staggerSteps ?? 0) > 0;

/** Whoever was wrong gets a bag of paint into the face. */
function tellBags({ pawns, phase }: Moment, before: Moment): Happening[] {
  if (phase !== "PLAYING") return [];
  return pawns.flatMap((pawn, position): Happening[] =>
    isPaying(pawn) && !isPaying(before.pawns[position])
      ? [{ kind: "HIT", position, text: "Daneben!" }]
      : [],
  );
}

function describePawn(
  desk: Desk,
  position: number,
  { phase, pawns, winners }: Moment,
): string {
  const count = desk.counts[position] ?? 0;
  if (phase === "EXPLAINING") return "poliert die Lupe";
  if (phase === "RANKING") {
    return winners.includes(position) ? "stinkreich" : "muss putzen gehen";
  }
  if (isPaying(pawns[position])) return "voller Farbe";
  return count > rules.goal - 4 ? "fast reich" : "schaut genau hin";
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
  if (phase !== "PLAYING" || !isPaying(pawns[desk.own])) return "";
  const flaw = desk.lastNote?.flaw;
  return flaw ? `Falsch! ${mistakes[flaw]}` : "Falsch! Der war echt.";
}
