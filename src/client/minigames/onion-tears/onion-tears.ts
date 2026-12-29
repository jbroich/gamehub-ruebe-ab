import { isDecisive } from "../../../shared/minigames/duel.ts";
import {
  createOnionTearsPawns,
  onionTears as rules,
  type OnionTearsDetails,
} from "../../../shared/minigames/onion-tears.ts";
import type { Minigame } from "../minigame.ts";
import { demo } from "./demo.ts";
import { createFlatOnionTears } from "./flat-picture.ts";
import { createOnionHappenings } from "./happenings.ts";
import { createOnionTearsOverlay } from "./OnionTearsOverlay.tsx";
import { OnionWatch } from "./onion-watch.ts";
import { createOnionTearsSounds } from "./sounds.ts";
import { announceSlice, describeFace, describeSlice } from "./words.ts";

export const onionTears: Minigame = {
  title: "Zwiebeltränen",
  motto: "Halt die Augen offen, so lange du dich traust",
  goal: "Augen zu vor dem Messer, aber später als der andere",
  explanation:
    "Wer zuerst zumacht oder zu spät ist, kriegt eine Träne. Bei drei Tränen ist Schluss.",
  demo,
  keys: [{ keys: "Leertaste", meaning: "Augen zu" }],
  verdicts: { winner: "Knochentrocken", others: "Nah am Wasser gebaut" },

  // Nobody leaves the table before it is over.
  describeExit: () => "",

  start(details) {
    const watch = new OnionWatch(details as OnionTearsDetails);
    return {
      move(pawns, inputs, step) {
        watch.note(inputs, step);
        return [...pawns];
      },
      waitingPawns: createOnionTearsPawns(),
      join: (own) => watch.join(own),
      update(news) {
        watch.details = news as OnionTearsDetails;
      },
      readMeter(moment) {
        const { number } = watch.findSlice(moment);
        return {
          value: watch.readTears(moment).join(":"),
          caption:
            number < watch.details.practiceCount
              ? "nur Übung"
              : `bei ${rules.mostTears} ist Schluss`,
        };
      },
      readScore: (position, moment) => ({
        value: watch.readTears(moment)[position === 0 ? 0 : 1],
        goal: rules.mostTears,
        isLowBest: true,
      }),
      findHappenings: createOnionHappenings(watch),
      describePawn: (position, moment) =>
        describeFace(watch, position === 0 ? 0 : 1, moment),
      tellNews(moment) {
        if (moment.phase !== "PLAYING") return "";
        const { number, result } = watch.findSlice(moment);
        return result ? "" : announceSlice(number, watch.details.practiceCount);
      },
      readBreak(moment, names) {
        const { number, result } = watch.findSlice(moment);
        if (moment.phase !== "PLAYING" || !result) return undefined;
        const stepsPast = moment.seenStep - result.step;
        return describeSlice(watch.details, number, stepsPast, names);
      },
      isDecisive: (moment) =>
        isDecisive(watch.readTears(moment), rules.mostTears),
      Overlay: createOnionTearsOverlay(watch),
      async loadScenery() {
        const { buildOnionTearsScenery, fieldOfView } =
          await import("../../scene/onion-tears/onion-tears-scenery.ts");
        return { build: buildOnionTearsScenery(watch), fieldOfView };
      },
      flatPicture: createFlatOnionTears(watch),
      sounds: createOnionTearsSounds(watch),
    };
  },
};
