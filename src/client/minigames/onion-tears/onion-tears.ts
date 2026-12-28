import {
  createOnionTearsPawns,
  type OnionTearsDetails,
  type OnionTearsPrivateDetails,
} from "../../../shared/minigames/onion-tears.ts";
import type { Minigame } from "../minigame.ts";
import { createFlatOnionTears } from "./flat-picture.ts";
import { createOnionTearsOverlay } from "./OnionTearsOverlay.tsx";
import { OnionWatch } from "./onion-watch.ts";
import { createOnionTearsSounds } from "./sounds.ts";
import { describeOnion, lookWords, tissueWords } from "./words.ts";

export const onionTears: Minigame = {
  title: "Zwiebeltränen",
  motto: "Halt die Augen offen, so lange du dich traust",
  explanation:
    "Jede Scheibe brennt mehr. Wer zuerst zumacht, verliert ein Taschentuch. Wer heult, verliert zwei, und mehr hat keiner. Wie schlimm es beim anderen ist, siehst du nur am Gesicht. Vielleicht.",
  keys: [
    {
      keys: "S oder ↓",
      meaning:
        "Zusammenreißen, genau wenn das Messer fällt. Brennt weniger, und keiner merkt was",
    },
    { keys: "Leertaste", meaning: "Augen zu, bevor es zu spät ist" },
  ],
  verdicts: { winner: "Knochentrocken", others: "Nah am Wasser gebaut" },

  // Nobody leaves the table before it is over.
  describeExit: () => "",

  start(details, _, privateDetails) {
    const watch = new OnionWatch(
      details as OnionTearsDetails,
      privateDetails as OnionTearsPrivateDetails | undefined,
    );
    return {
      move: (pawns) => [...pawns],
      waitingPawns: createOnionTearsPawns(),
      update(news, privateNews) {
        watch.update(
          news as OnionTearsDetails,
          privateNews as OnionTearsPrivateDetails | undefined,
        );
      },
      readMeter: (moment) => ({
        value: String(watch.countSlices(moment)),
        caption: watch.countSlices(moment) === 1 ? "Scheibe" : "Scheiben",
      }),
      describePawn(position, moment) {
        const side = position === 0 ? 0 : 1;
        if (moment.phase === "EXPLAINING") return "atmet noch durch";
        if (moment.phase === "RANKING") {
          return tissueWords[watch.readTissues(moment)[side]] ?? "";
        }
        return lookWords[watch.findLook(side, moment)];
      },
      tellNews(moment, names) {
        const { result } = watch.findOnion(moment);
        return result ? describeOnion(result, names) : "";
      },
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
