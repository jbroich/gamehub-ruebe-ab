import {
  createPeelerRules,
  findImpact,
  type PeelerDetails,
  type PeelerRound,
  stepsOutside,
} from "../../../shared/minigames/peeler.ts";
import { idle, type Pawn } from "../../../shared/movement.ts";
import { createRandom } from "../../../shared/random.ts";
import type { Demo, DemoCaption, DemoRound } from "../minigame.ts";

/**
 * In the first round, the roller first bluffs and then strikes. In the second
 * one, it means it at once. Found by trying all of them.
 */
const seed = 3951;
/** So long after a round has begun, everybody else gives up. */
const patience = [64, 82, 71, 96, 88] as const;
/** The star stays in there for the first rattling, and leaves at this one. */
const bravery = 2;

export const peelerDemo: Demo = {
  start(figureCount, own) {
    // What happens when is only known after it has been played once.
    const captions = findCaptions(create(figureCount, own));
    return { ...create(figureCount, own), captions };
  },
};

type Play = Omit<DemoRound, "captions">;

function create(figureCount: number, own: number): Play {
  const rules = createPeelerRules({
    figureCount,
    random: createRandom(seed),
  });
  const star = Math.max(0, own);
  /** When the roller has rattled, by round. */
  const alarms = new Map<PeelerRound["from"], number[]>();

  return {
    rules,
    star,
    length: 356,
    steer: (pawns, step) => {
      const { rounds, moves } = rules.details;
      const round = rounds.at(-1);
      if (!round) return pawns.map(() => idle);
      const known = alarms.get(round.from) ?? [];
      const latest = moves.at(-1);
      if (latest?.isAlarm && !known.includes(latest.step)) {
        known.push(latest.step);
      }
      alarms.set(round.from, known);
      return pawns.map((pawn, position) => {
        const other = position < star ? position : position - 1;
        // Somebody cannot wait for the next round, but that changes nothing yet.
        const isBored = round.endsAt !== undefined && step % 40 < 4;
        if (position !== star && isBored) return { ...idle, jump: true };
        const leavesAt =
          position === star
            ? rounds.length === 1
              ? (known[bravery - 1] ?? Infinity) + 6
              : // Believes that it only bluffs again.
                findImpact(moves, step) + 2
            : round.from + (patience[other] ?? 70);
        return { ...idle, jump: leavesTime(pawn, step, leavesAt) };
      });
    },
  };
}

/** Nobody lets go of a key at once. */
function leavesTime(pawn: Pawn, step: number, leavesAt: number): boolean {
  return step >= leavesAt && stepsOutside(pawn) < 6;
}

function findCaptions({ rules, star, steer, length }: Play): DemoCaption[] {
  const captions: DemoCaption[] = [
    { from: 0, text: "Je länger drin, desto mehr Kohle" },
  ];
  const tell = (count: number, from: number, text: string) => {
    if (captions.length === count) captions.push({ from, text });
  };
  let { pawns } = rules;
  for (let step = 1; step <= length; step++) {
    pawns = rules.step(pawns, steer(pawns, step), step);
    const { rounds, moves, results } = rules.details as PeelerDetails;
    if (moves.at(-1)?.isAlarm) {
      tell(1, step, "Sie rattert! Manchmal ist es nur ein Bluff");
    }
    if (stepsOutside(pawns[star] as Pawn) === 1 && rounds.length === 1) {
      tell(2, step, "Der Letzte kriegt das Doppelte");
    }
    if (results.length === 2) tell(3, step, "Zu lange gewartet: geschält");
  }
  return captions;
}
