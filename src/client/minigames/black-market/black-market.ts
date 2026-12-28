import {
  blackMarket as rules,
  type BlackMarketDetails,
  type BlackMarketPrivateDetails,
  createBlackMarketPawns,
} from "../../../shared/minigames/black-market.ts";
import type { Minigame } from "../minigame.ts";
import { createBlackMarketOverlay } from "./BlackMarketOverlay.tsx";
import { createFlatBlackMarket } from "./flat-picture.ts";
import { MarketWatch } from "./market-watch.ts";
import { createBlackMarketSounds } from "./sounds.ts";
import { countToads, describeSale, describeTag } from "./words.ts";

export const blackMarket: Minigame = {
  title: "Schwarzmarkt",
  motto: "Biete heimlich auf Kisten, deren Inhalt keiner kennt",
  explanation:
    "Was oben rausguckt, sehen alle. Durch deinen Ritz siehst nur du noch etwas. Das höchste Gebot zahlt und kriegt alles, auch den Müll. Wer am Ende die meisten Kröten hat, gewinnt.",
  keys: [
    { keys: "A, D oder ←, →", meaning: "Gebot runter oder rauf" },
    {
      keys: "Leertaste",
      meaning: "Abgeben. Bei gleichem Gebot kriegt es, wer weniger hat",
    },
  ],
  verdicts: { winner: "Reich und schuldig", others: "Über den Tisch gezogen" },

  // Whoever is broke still stays until the end.
  describeExit: () => "",

  start(details, figureCount, privateDetails) {
    const watch = new MarketWatch(
      details as BlackMarketDetails,
      privateDetails as BlackMarketPrivateDetails | undefined,
    );
    return {
      move: watch.move,
      waitingPawns: createBlackMarketPawns(figureCount),
      update(news, privateNews) {
        watch.update(
          news as BlackMarketDetails,
          privateNews as BlackMarketPrivateDetails | undefined,
        );
      },
      readMeter: (moment) => ({
        value: `${watch.findCrate(moment) + 1}/${rules.crates.length}`,
        caption: "Kiste",
      }),
      describePawn: (position, moment) =>
        countToads(watch.readPurses(moment)[position] ?? 0),
      describeTag: (position, moment) => describeTag(watch, position, moment),
      tellNews(moment, names) {
        const scene = watch.findScene(moment);
        return scene?.isTotalKnown ? describeSale(scene.sale, names) : "";
      },
      Overlay: createBlackMarketOverlay(watch),
      async loadScenery() {
        const { createBlackMarketPlan } =
          await import("../../scene/black-market/black-market-scenery.ts");
        return createBlackMarketPlan(watch, figureCount);
      },
      flatPicture: createFlatBlackMarket(watch, figureCount),
      sounds: createBlackMarketSounds(watch),
    };
  },
};
