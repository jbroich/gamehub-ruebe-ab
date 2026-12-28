import {
  countPoints,
  createMarketBellPawns,
  marketBell as rules,
  type MarketBellDetails,
  type MarketBellEvent,
  moveAtMarketBell,
  type Signal,
} from "../../../shared/minigames/market-bell.ts";
import type { Minigame } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { createFlatMarketBell } from "./flat-picture.ts";
import { createMarketBellSounds } from "./sounds.ts";

export const marketBell: Minigame = {
  title: "Marktglocke",
  motto: "Schlag zu, sobald die Glocke läutet",
  explanation:
    "Wer zuerst trifft, kriegt den Punkt, und wer ohne Glocke zuckt, verschenkt ihn.",
  keys: [
    { keys: "Leertaste", meaning: "Zuschlagen, aber nur bei DONG!" },
    { keys: "KLONK, TRÖT", meaning: "Pfanne und Hupe. Finger weg!" },
  ],
  verdicts: {
    winner: "Hellwach",
    others: "Hat Beulen",
    draw: "Nehmen sich nichts",
  },

  // Nobody ever is.
  describeExit: () => "",

  start(details) {
    let known = details as MarketBellDetails;
    const readLog = () => known.log;
    return {
      move: moveAtMarketBell,
      waitingPawns: createMarketBellPawns(),
      update(news) {
        known = news as MarketBellDetails;
      },
      readMeter({ seenStep }) {
        const points = countPoints(known.log, seenStep);
        return {
          value: points.join(":"),
          caption: `${rules.pointsToWin} Treffer reichen`,
        };
      },
      describePawn: (position, moment) =>
        describePawn(known.log, position, moment),
      tellNews: ({ seenStep }, names) =>
        describeResult(known.log, seenStep, names),
      async loadScenery() {
        const { buildMarketBellScenery, fieldOfView } =
          await import("../../scene/market-bell/market-bell-scenery.ts");
        return { build: buildMarketBellScenery(() => known), fieldOfView };
      },
      flatPicture: createFlatMarketBell(readLog),
      sounds: createMarketBellSounds(readLog),
    };
  },
};

/** What somebody hits who does not wait for the bell. */
const blunders: Readonly<Record<Signal, string>> = {
  PAN: "fällt auf die Pfanne rein",
  HORN: "fällt auf die Hupe rein",
  // Not even a sprinter would have been that fast.
  BELL: "hat geraten",
};

/** The last thing that was decided, until the next noise. */
export function describeResult(
  log: readonly MarketBellEvent[],
  seenStep: number,
  names: readonly string[],
): string {
  const seen = log.filter(({ step }) => step <= seenStep);
  const result = seen.at(-1);
  if (!result || !("reason" in result)) return "";
  switch (result.reason) {
    case "FASTER": {
      const seconds = (result.milliseconds / 1000).toFixed(2);
      const time = seconds.replace(".", ",");
      return `${names[result.winner]} trifft nach ${time} Sekunden.`;
    }
    case "FOOLED": {
      const loser = names[1 - result.winner];
      const before = seen.at(-2);
      return before && "signal" in before
        ? `${loser} ${blunders[before.signal]}.`
        : `${loser} zuckt ganz ohne Grund.`;
    }
    case "BOTH_FOOLED":
      return "Beide reingefallen. Kein Punkt.";
    case "TIE":
      return "Auf die Millisekunde gleich. Kein Punkt.";
    case "ASLEEP":
      return "Es hat geläutet. Jemand wach?";
  }
}

function describePawn(
  log: readonly MarketBellEvent[],
  position: number,
  { phase, pawns, seenStep, winners }: Moment,
): string {
  if (phase === "EXPLAINING" || phase === "COUNTDOWN") return "lauscht";
  if (phase === "RANKING") {
    if (winners.length !== 1) return "halb wach";
    return winners.includes(position) ? "hellwach" : "hört Glocken";
  }
  if ((pawns[position]?.staggerSteps ?? 0) > 0) return "kassiert eine";
  const count = countPoints(log, seenStep)[position === 0 ? 0 : 1];
  if (count === 0) return "kein Treffer";
  return count === 1 ? "ein Treffer" : `${count} Treffer`;
}
