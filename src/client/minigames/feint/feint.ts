import {
  createFeintPawns,
  feint as rules,
  type FeintDetails,
  type FeintPrivateDetails,
} from "../../../shared/minigames/feint.ts";
import type { Minigame } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { FeintWatch } from "./feint-watch.ts";
import { createFeintOverlay } from "./FeintOverlay.tsx";
import { createFlatFeint } from "./flat-picture.ts";
import { createFeintSounds } from "./sounds.ts";
import { countTeeth, describeExchange, moveWords } from "./words.ts";

export const feint: Minigame = {
  title: "Finte",
  motto: "Schlag, Block oder Täuschung? Beide wählen gleichzeitig",
  explanation:
    "Beide wählen heimlich, dann knallt es. Was du liegen lässt, haut doppelt und dreifach rein, was du gerade hattest, nur einfach. Vier Zähne hat jeder. Noch.",
  keys: [
    { keys: "A oder ←", meaning: "Schlag. Trifft jeden, der täuscht" },
    { keys: "S oder ↓", meaning: "Block. Fängt den Schlag und gibt zurück" },
    { keys: "D oder →", meaning: "Täuschung. Haut am Block vorbei" },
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
      readMeter: (moment) => ({
        value: `${countExchange(watch, moment)}/${rules.mostExchanges}`,
        caption: "Runde",
      }),
      describePawn: (position, moment) =>
        describePawn(watch, position === 0 ? 0 : 1, moment),
      tellNews(moment, names) {
        const scene = watch.findScene(moment);
        if (!scene) return "";
        const lastImpact = scene.choreography.impacts.at(-1)?.at ?? 0.35;
        const isTold = scene.seconds >= lastImpact;
        return isTold ? describeExchange(scene.exchange, names) : "";
      },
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

/** The first one is number 1. An exchange counts until its scene is over. */
function countExchange(watch: FeintWatch, moment: Moment): number {
  const isShown = watch.findScene(moment) !== undefined || watch.isDecided;
  const over = watch.details.log.filter(({ step }) => step <= moment.seenStep);
  const number = over.length + (isShown ? 0 : 1);
  return Math.min(rules.mostExchanges, Math.max(1, number));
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
