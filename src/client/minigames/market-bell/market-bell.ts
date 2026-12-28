import {
  countPoints,
  createMarketBellPawns,
  marketBell as rules,
  type MarketBellDetails,
  type MarketBellEvent,
  moveAtMarketBell,
  type Signal,
} from "../../../shared/minigames/market-bell.ts";
import type { Happening, Minigame } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { marketBellDemo } from "./demo.ts";
import { createFlatMarketBell } from "./flat-picture.ts";
import { createMarketBellSounds } from "./sounds.ts";

export const marketBell: Minigame = {
  title: "Marktglocke",
  motto: "Schlag zu, sobald die Glocke läutet",
  goal: "Wer bei der Glocke zuerst zuschlägt, kriegt den Punkt",
  explanation:
    "Pfanne und Hupe zählen nicht. Wer da zuckt, verschenkt den Punkt.",
  demo: marketBellDemo,
  keys: [{ keys: "Leertaste", meaning: "Zuschlagen bei DONG!" }],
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
      readScore: (position, { seenStep }) => ({
        value: countPoints(known.log, seenStep)[position === 0 ? 0 : 1],
        goal: rules.pointsToWin,
      }),
      findHappenings: (moment, before) =>
        findBlows(known.log, before.seenStep, moment.seenStep),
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

/** The same for whoever has just done it, in as few letters as possible. */
const shortBlunders: Readonly<Record<Signal, string>> = {
  PAN: "Nur Pfanne",
  HORN: "Nur Hupe",
  BELL: "Geraten!",
};

/**
 * Who was hit between two steps, and what for. The umpire takes a moment to
 * decide, so nobody could tell that from the figures alone.
 */
export function findBlows(
  log: readonly MarketBellEvent[],
  from: number,
  to: number,
): Happening[] {
  return log.flatMap((event, index) => {
    if (!("reason" in event) || event.step <= from || event.step > to) {
      return [];
    }
    if (event.reason === "ASLEEP") return [];
    const isBlunder =
      event.reason === "FOOLED" || event.reason === "BOTH_FOOLED";
    const last = log[index - 1];
    const text =
      last && "signal" in last ? shortBlunders[last.signal] : "Zu früh!";
    const hit = "winner" in event ? [1 - event.winner] : [0, 1];
    return hit.map((position) => ({
      kind: "HIT",
      position,
      by: 1 - position,
      ...(isBlunder && { text }),
    }));
  });
}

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
