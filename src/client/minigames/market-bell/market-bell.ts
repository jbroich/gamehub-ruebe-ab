import { isDecisive } from "../../../shared/minigames/duel.ts";
import {
  countPoints,
  createMarketBellPawns,
  marketBell as rules,
  type MarketBellDetails,
  type MarketBellEvent,
  moveAtMarketBell,
  type RoundResult,
  type Signal,
} from "../../../shared/minigames/market-bell.ts";
import { describeRoundEnd } from "../duel-words.ts";
import type { Happening, Minigame, RoundBreak } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { marketBellDemo } from "./demo.ts";
import { createFlatMarketBell } from "./flat-picture.ts";
import { createMarketBellSounds } from "./sounds.ts";

export const marketBell: Minigame = {
  title: "Marktglocke",
  motto: "Schlag zu, sobald die Glocke läutet",
  goal: "Schlag bei der Glocke zuerst zu. Drei Punkte gewinnen",
  explanation:
    "Pfanne und Hupe zählen nicht. Wer da zuckt, verschenkt den Punkt.",
  demo: marketBellDemo,
  keys: [{ keys: "Leertaste", meaning: "Zuschlagen bei DONG!" }],
  verdicts: {
    winner: "Hellwach",
    others: "Hat Beulen",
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
          caption: `${rules.pointsToWin} Punkte gewinnen`,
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
      readBreak: ({ seenStep }, names) =>
        describeBreak(known.log, seenStep, names),
      isDecisive: ({ seenStep }) =>
        isDecisive(countPoints(known.log, seenStep), rules.pointsToWin),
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
    if (event.reason === "ASLEEP" || event.reason === "LOT") return [];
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

/** Who got the last point, until the next round begins. */
export function describeBreak(
  log: readonly MarketBellEvent[],
  seenStep: number,
  names: readonly string[],
): RoundBreak | undefined {
  const results = log.flatMap((event) =>
    "reason" in event && event.step <= seenStep ? [event] : [],
  );
  const result = results.at(-1);
  if (!result) return undefined;
  const score = countPoints(log, seenStep);
  const isOver =
    result.reason === "LOT" ||
    results.length >= rules.mostRounds ||
    Math.max(...score) >= rules.pointsToWin;
  const stepsLeft = result.step + rules.breakLength - seenStep;
  if (!isOver && stepsLeft <= 0) return undefined;
  return describeRoundEnd(
    {
      score,
      goal: rules.pointsToWin,
      winner: "winner" in result ? (result.winner === 0 ? 0 : 1) : undefined,
      reason: explainResult(log, result, names),
      stepsPast: seenStep - result.step,
      next: results.length + 1,
      ...(!isOver && { stepsLeft }),
    },
    names,
  );
}

function explainResult(
  log: readonly MarketBellEvent[],
  result: MarketBellEvent & RoundResult,
  names: readonly string[],
): string {
  switch (result.reason) {
    case "FASTER": {
      const seconds = (result.milliseconds / 1000).toFixed(2);
      const time = seconds.replace(".", ",");
      return `${names[result.winner]} trifft nach ${time} Sekunden.`;
    }
    case "FOOLED": {
      const loser = names[1 - result.winner];
      const before = log[log.indexOf(result) - 1];
      return before && "signal" in before
        ? `${loser} ${blunders[before.signal]}.`
        : `${loser} zuckt ganz ohne Grund.`;
    }
    case "BOTH_FOOLED":
      return "Beide reingefallen.";
    case "TIE":
      return "Beide gleich schnell.";
    case "ASLEEP":
      return "Es hat geläutet. Jemand wach?";
    case "LOT":
      return "Keiner war besser. Das Los entscheidet.";
  }
}

function describePawn(
  log: readonly MarketBellEvent[],
  position: number,
  { phase, pawns, seenStep, winners }: Moment,
): string {
  if (phase === "EXPLAINING" || phase === "COUNTDOWN") return "lauscht";
  if (phase === "RANKING") {
    return winners.includes(position) ? "hellwach" : "hört Glocken";
  }
  if ((pawns[position]?.staggerSteps ?? 0) > 0) return "kassiert eine";
  const count = countPoints(log, seenStep)[position === 0 ? 0 : 1];
  if (count === rules.pointsToWin - 1) return "fast geschafft";
  if (count === 0) return "kein Treffer";
  return count === 1 ? "ein Treffer" : `${count} Treffer`;
}
