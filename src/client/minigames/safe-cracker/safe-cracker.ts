import {
  createCrackers,
  safeCracker as rules,
  type SafeCrackerDetails,
  type SafeCrackerSecrets,
  turnDials,
} from "../../../shared/minigames/safe-cracker.ts";
import { isDecisive } from "../../../shared/minigames/duel.ts";
import { idle } from "../../../shared/movement.ts";
import { describeRoundEnd } from "../duel-words.ts";
import type { Minigame, RoundBreak } from "../minigame.ts";
import { demo } from "./demo.ts";
import { createFlatSafeCracker } from "./flat-picture.ts";
import { Locks } from "./locks.ts";
import { createSafeCrackerSounds } from "./sounds.ts";

export const safeCracker: Minigame = {
  title: "Tresorknacker",
  motto: "Knack das Schloss nach Gehör, bevor es der andere tut",
  goal: "Knack zwei Tresore vor der Konkurrenz",
  demo,
  explanation: "Dreh, bis die Nadel zittert. Dort loslassen und stillhalten.",
  keys: [{ keys: "A, D oder ←, →", meaning: "Am Rad drehen" }],
  verdicts: { winner: "Abgeräumt", others: "Erwischt" },

  /** Nobody leaves without the content of the safe. */
  describeExit: () => "",

  start(details, _, privateDetails) {
    const locks = new Locks(
      details as SafeCrackerDetails,
      privateDetails as SafeCrackerSecrets | undefined,
    );
    return {
      // Between two safes, nobody can turn anything.
      move: (pawns, inputs, step) =>
        turnDials(
          pawns,
          locks.findInterval(step) ? [idle, idle] : inputs,
          step,
        ),
      waitingPawns: createCrackers(),
      update: (news) => locks.update(news as SafeCrackerDetails),
      readMeter: ({ seenStep }) => ({
        value: locks.readScore(seenStep).join(":"),
        caption: `${rules.pointsToWin} Tresore gewinnen`,
      }),
      readScore: (position, { seenStep }) => ({
        value: locks.readScore(seenStep)[position === 0 ? 0 : 1],
        goal: rules.pointsToWin,
      }),
      readBreak: ({ phase, seenStep }, names) =>
        phase === "PLAYING" ? describeWin(locks, seenStep, names) : undefined,
      isDecisive: ({ seenStep }) =>
        isDecisive(locks.readScore(seenStep), rules.pointsToWin),
      describePawn(position, { phase, winners, seenStep }) {
        if (phase === "EXPLAINING") return "wärmt die Finger";
        if (phase === "RANKING") {
          return winners.includes(position) ? "steinreich" : "hört die Sirene";
        }
        const interval = locks.findInterval(seenStep);
        if (interval) {
          const isLucky = interval.win.winner === position;
          return isLucky ? "räumt ab" : "hört die Sirene";
        }
        const count = locks.countOf(position);
        return count === 1 ? "1 Bolzen auf" : `${count} Bolzen auf`;
      },
      async loadScenery() {
        const { buildSafeCrackerScenery, fieldOfView } =
          await import("../../scene/safe-cracker/safe-cracker-scenery.ts");
        return { build: buildSafeCrackerScenery(locks), fieldOfView };
      },
      flatPicture: createFlatSafeCracker(locks),
      sounds: createSafeCrackerSounds(locks),
    };
  },
};

/** Who has got a safe open, until the next one stands there. */
function describeWin(
  locks: Locks,
  seenStep: number,
  names: readonly string[],
): RoundBreak | undefined {
  const interval = locks.findInterval(seenStep);
  if (!interval) return undefined;
  const { win, isLast, stepsPast } = interval;
  const score = locks.readScore(seenStep);
  const winner = names[win.winner] ?? "";
  const reasons = {
    OPEN: `${winner} hat alle ${rules.boltCount} Bolzen auf.`,
    TIME: `Zeit um, und ${winner} war weiter.`,
    LOT: "Keiner war weiter. Das Los entscheidet.",
  };
  return describeRoundEnd(
    {
      score,
      goal: rules.pointsToWin,
      winner: win.winner,
      reason: reasons[win.reason],
      stepsPast,
      next: score[0] + score[1] + 1,
      ...(!isLast && { stepsLeft: rules.breakSteps - stepsPast }),
    },
    names,
  );
}
