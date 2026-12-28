import {
  blackMarket as rules,
  type BlackMarketDetails,
  type BlackMarketPrivateDetails,
  createBlackMarketPawns,
} from "../../../shared/minigames/black-market.ts";
import type { Minigame } from "../minigame.ts";
import { createBlackMarketOverlay } from "./BlackMarketOverlay.tsx";
import { demo } from "./demo.ts";
import { createFlatBlackMarket } from "./flat-picture.ts";
import { cratePlace, findMarketHappenings } from "./happenings.ts";
import { MarketWatch } from "./market-watch.ts";
import { createBlackMarketSounds } from "./sounds.ts";
import {
  announceCrate,
  describeBidder,
  describeSale,
  describeTag,
} from "./words.ts";

export const blackMarket: Minigame = {
  title: "Schwarzmarkt",
  motto: "Biete heimlich auf Kisten, deren Inhalt keiner kennt",
  goal: "Wer am Ende die meisten Kröten hat, gewinnt",
  explanation:
    "Das höchste Gebot zahlt und kriegt alles, was in der Kiste ist. Auch den Müll.",
  demo,
  keys: [
    { keys: "A, D oder ←, →", meaning: "Gebot runter oder rauf" },
    { keys: "Leertaste", meaning: "Gebot abgeben" },
  ],
  verdicts: { winner: "Reich und schuldig", others: "Über den Tisch gezogen" },

  // Whoever is broke still stays until the end.
  describeExit: () => "",

  start(details, figureCount, privateDetails) {
    const watch = new MarketWatch(
      details as BlackMarketDetails,
      privateDetails as BlackMarketPrivateDetails | undefined,
    );
    let own = -1;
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
        describeBidder(watch, position, moment),
      readScore: (position, moment) => ({
        value: watch.readPurses(moment)[position] ?? 0,
      }),
      join(position) {
        own = position;
      },
      findHappenings: (now, before) =>
        findMarketHappenings(watch, own, now, before),
      // Until somebody has bid for the first time, this is all that matters.
      findTarget(_, moment) {
        const hasBid = Boolean(watch.readOwnBid(moment)?.bid);
        const isFirst = watch.findCrate(moment) === 0;
        const isSold = watch.findScene(moment) !== undefined;
        return isFirst && !hasBid && !isSold ? cratePlace : undefined;
      },
      describeTag: (position, moment) => describeTag(watch, position, moment),
      tellNews(moment, names) {
        const scene = watch.findScene(moment);
        if (scene) {
          return scene.isTotalKnown ? describeSale(scene.sale, names) : "";
        }
        if (moment.phase !== "PLAYING") return "";
        return announceCrate(watch.findCrate(moment), rules.crates.length);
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
