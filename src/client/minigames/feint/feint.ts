import {
  createFeintPawns,
  feint as rules,
  type FeintDetails,
  type FeintPrivateDetails,
} from "../../../shared/minigames/feint.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import type { Happening, Minigame } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { sceneSpeed } from "./choreography.ts";
import { feintDemo } from "./demo.ts";
import { FeintWatch } from "./feint-watch.ts";
import { createFeintOverlay } from "./FeintOverlay.tsx";
import { createFlatFeint } from "./flat-picture.ts";
import { createFeintSounds } from "./sounds.ts";
import { countTeeth, describeBite, moveWords } from "./words.ts";

const strikes = "Schlag, trifft Täuschung";
const blocks = "Block, stoppt Schlag";

export const feint: Minigame = {
  title: "Finte",
  motto: "Schlag, Block oder Täuschung? Beide wählen gleichzeitig",
  goal: "Wer am Ende mehr Zähne hat, gewinnt",
  explanation:
    "Beide wählen heimlich. Was du lange nicht benutzt hast, trifft bis zu dreifach.",
  demo: feintDemo,
  // Towards the other one strikes, away from them blocks.
  keys: [
    { keys: "D oder →", meaning: strikes, positions: [0] },
    { keys: "A oder ←", meaning: blocks, positions: [0] },
    { keys: "A oder ←", meaning: strikes, positions: [1] },
    { keys: "D oder →", meaning: blocks, positions: [1] },
    { keys: "S oder ↓", meaning: "Täuschung, foppt Block" },
  ],
  verdicts: { winner: "Hat noch Biss", others: "Isst ab heute Suppe" },

  // Nobody leaves the ring before it is over.
  describeExit: () => "",

  start(details, _, privateDetails) {
    const watch = new FeintWatch(
      details as FeintDetails,
      privateDetails as FeintPrivateDetails | undefined,
    );
    return {
      move: (pawns) => [...pawns],
      waitingPawns: createFeintPawns(),
      update(news, privateNews) {
        watch.details = news as FeintDetails;
        watch.privateDetails = (privateNews ?? {}) as FeintPrivateDetails;
      },
      readMeter(moment) {
        const number = countExchange(watch, moment);
        // Whoever loses the next tooth after the last round has lost.
        return number > rules.mostExchanges
          ? { value: String(number), caption: "der nächste Zahn zählt" }
          : { value: `${number}/${rules.mostExchanges}`, caption: "Runde" };
      },
      describePawn: (position, moment) =>
        describePawn(watch, position === 0 ? 0 : 1, moment),
      readBreak(moment, names) {
        if (moment.phase !== "PLAYING") return undefined;
        const scene = watch.findScene(moment);
        if (scene && !watch.hasLanded(scene)) return undefined;
        // The last sign stays until the ranking comes.
        if (!scene && !watch.isDecided) return undefined;
        return describeBite(watch.details, moment.seenStep, names);
      },
      isDecisive: (moment) => watch.isLastBite(moment),
      readScore: (position, moment) => ({
        value: watch.readStandings(moment)[position === 0 ? 0 : 1].teeth,
      }),
      findHappenings: (moment, before) => findImpacts(watch, moment, before),
      Overlay: createFeintOverlay(watch),
      async loadScenery() {
        const { buildFeintScenery, fieldOfView } =
          await import("../../scene/feint/feint-scenery.ts");
        return { build: buildFeintScenery(watch), fieldOfView };
      },
      flatPicture: createFlatFeint(watch),
      sounds: createFeintSounds(watch),
    };
  },
};

/** Everybody whom a blow has just reached, and every blow that got stuck. */
function findImpacts(
  watch: FeintWatch,
  moment: Moment,
  { seenStep: seenBefore }: Moment,
): Happening[] {
  const scene = watch.findScene(moment);
  if (!scene) return [];
  const { step } = scene.exchange;
  const { seconds } = scene;
  const secondsBefore = ((seenBefore - step) / stepsPerSecond) * sceneSpeed;
  return scene.choreography.impacts.flatMap(
    ({ at, target, isBlocked }): Happening[] => {
      if (at > seconds || at <= secondsBefore) return [];
      if (isBlocked)
        return [{ kind: "BRING", position: target, text: "Dicht!" }];
      return [{ kind: "HIT", position: target, by: 1 - target }];
    },
  );
}

/** The first one is number 1. An exchange counts until its scene is over. */
function countExchange(watch: FeintWatch, moment: Moment): number {
  const isShown = watch.findScene(moment) !== undefined || watch.isDecided;
  const over = watch.details.log.filter(({ step }) => step <= moment.seenStep);
  const number = over.length + (isShown ? 0 : 1);
  return Math.max(1, number);
}

function describePawn(
  watch: FeintWatch,
  position: 0 | 1,
  moment: Moment,
): string {
  const { phase } = moment;
  if (phase === "EXPLAINING") return "wärmt sich auf";
  if (phase === "COUNTDOWN") return "im Ring";
  if (phase === "RANKING") {
    return countTeeth(watch.readStandings(moment)[position].teeth);
  }
  const scene = watch.findScene(moment);
  if (scene) {
    const move = scene.exchange.moves[position];
    return move === "NOTHING" ? "pennt" : moveWords[move].doing;
  }
  return watch.details.hasChosen[position] ? "hat gewählt" : "überlegt";
}
