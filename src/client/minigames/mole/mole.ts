import {
  createMoleMove,
  createMolePawns,
  mole as numbers,
  type MoleDetails,
  type MolePrivateDetails,
  readPull,
} from "../../../shared/minigames/mole.ts";
import { idle } from "../../../shared/movement.ts";
import type { Minigame, Team } from "../minigame.ts";
import { createFlatMole } from "./flat-picture.ts";
import { createMoleOverlay } from "./MoleOverlay.tsx";
import { MoleWatch } from "./mole-watch.ts";
import { createMoleSounds } from "./sounds.ts";
import {
  describeCarrier,
  describeCrash,
  describeTag,
  describeVerdict,
} from "./words.ts";

export const mole: Minigame = {
  title: "Maulwurf",
  motto: "Alle tragen den Tresor, einer sabotiert",
  explanation:
    "Der Boden ist mal links, mal rechts morsch. Jeder sieht andere Risse, und nicht jeder stimmt. Kommt der Tresor an, gewinnt die Bande. Nach drei Krachern ist er weg, und jeder zeigt auf einen. Trifft die Mehrheit den Maulwurf, gewinnt sie doch noch. Zu sechst gibt es zwei. Wer du bist, steht gleich auf deinem Zettel.",
  keys: [
    {
      keys: "A, D oder ←, →",
      meaning: "Tresor nach links oder rechts ziehen. Am Ende: auf wen zeigen",
    },
    { keys: "W oder ↑", meaning: "Halten, um den Zettel noch mal zu lesen" },
  ],
  verdicts: { winner: "Sauber geblieben", others: "Im Dreck gelandet" },

  // Only the safe can fall.
  describeExit: () => "",

  start(details, figureCount, privateDetails) {
    const watch = new MoleWatch(
      details as MoleDetails,
      privateDetails as MolePrivateDetails | undefined,
    );
    const move = createMoleMove(() => watch.details);
    return {
      move(pawns, inputs, step) {
        watch.note(inputs, step);
        return move(pawns, inputs, step);
      },
      guessInput: (pawn) => ({ ...idle, x: readPull(pawn) }),
      waitingPawns: createMolePawns(figureCount),
      join: (own) => watch.join(own),
      update(news, privateNews) {
        watch.update(
          news as MoleDetails,
          privateNews as MolePrivateDetails | undefined,
        );
      },
      readMeter(moment) {
        if (watch.findStage(moment) === "ACCUSING") {
          const seconds = watch.findTimeLeft(moment) * numbers.accusingSteps;
          return { value: String(Math.ceil(seconds / 30)), caption: "Zeigen!" };
        }
        const crashes = watch.countCrashes(moment);
        return {
          value: `${crashes}/${numbers.mostCrashes}`,
          caption: "Kracher",
        };
      },
      // Whoever knows the teams knows the mole. So nobody hears of any before the
      // verdict, and the ranking is the first one to show them.
      get teams() {
        const { verdict } = watch.details;
        return verdict && createTeams(verdict.moles, figureCount);
      },
      describePawn: (position, moment) =>
        describeCarrier(watch, position, moment),
      describeTag: (position, moment) => describeTag(watch, position, moment),
      tellNews(moment, names) {
        const verdict = watch.findVerdict(moment);
        if (verdict) return describeVerdict(verdict, names);
        const crash = watch.findCrash(moment);
        return crash ? describeCrash(crash, names) : "";
      },
      Overlay: createMoleOverlay(watch),
      async loadScenery() {
        const { buildMoleScenery, fieldOfView } =
          await import("../../scene/mole/mole-scenery.ts");
        return { build: buildMoleScenery(watch), fieldOfView };
      },
      flatPicture: createFlatMole(watch),
      sounds: createMoleSounds(watch),
    };
  },
};

function createTeams(moles: readonly number[], figureCount: number): Team[] {
  const everybody = Array.from({ length: figureCount }, (_, index) => index);
  const crew = everybody.filter((position) => !moles.includes(position));
  return [
    {
      name: moles.length === 1 ? "Maulwurf" : "Maulwürfe",
      task: "",
      keys: [],
      positions: moles,
    },
    { name: "Die Bande", task: "", keys: [], positions: crew },
  ];
}
