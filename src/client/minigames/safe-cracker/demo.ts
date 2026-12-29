import {
  createSafeCrackerRules,
  readDial,
} from "../../../shared/minigames/safe-cracker.ts";
import { idle, type Input, type Pawn } from "../../../shared/movement.ts";
import { createRandom } from "../../../shared/random.ts";
import type { Demo } from "../minigame.ts";

/** Everybody looks at the safe first. In steps. */
const startsAt = 34;
/** So many marks too far, until somebody notices. The star only does it once. */
const overshoot = 10;
/** Close to the catch, a hand only taps: so long, and then a short break. */
const tap = { steps: 3, rest: 4 } as const;
/** In steps. So long, everybody needs to read a caption. */
const readable = 45;
/** After every bolt, a moment to be happy about it. */
const pauseSteps = { star: 14, other: 26 } as const;

/**
 * The star turns past the first catch, comes back and lets go. After that, it is
 * faster than the other one.
 */
export const demo: Demo = {
  start(_, own) {
    const star = own === 1 ? 1 : 0;
    const { rules, steer } = perform(star);
    const { turnsBackAt, bolts } = rehearse(star);
    const [firstBolt = 0] = bolts;
    const lastBolt = bolts.at(-1) ?? 0;
    return {
      rules,
      steer,
      star,
      length: lastBolt + 58,
      captions: [
        { from: 0, text: "Dreh, bis die Nadel zittert" },
        { from: turnsBackAt, text: "Zu weit? Ein bisschen zurück" },
        {
          from: Math.max(firstBolt - 6, turnsBackAt + readable),
          text: "Loslassen, und ein Bolzen springt auf",
        },
        { from: lastBolt, text: "Drei auf, Tresor auf. Zwei davon gewinnen" },
      ],
    };
  },
};

/** On these dials, both are about equally fast, whichever one is the star. */
const seed = 15;

function perform(star: 0 | 1) {
  const rules = createSafeCrackerRules({
    figureCount: 2,
    random: createRandom(seed),
  });
  /** Whether somebody has turned too far and is on the way back. */
  const isBack = [false, false];

  function turn(pawn: Pawn, position: number, step: number): Input {
    const isStar = position === star;
    const { count, at } = rules.details.opened[position] ?? { count: 0, at: 0 };
    const pause = pauseSteps[isStar ? "star" : "other"];
    const goesAt = count === 0 ? startsAt + (isStar ? 0 : 9) : at + pause;
    const isHasty = isStar ? count === 0 : count !== 1;
    if (step < goesAt) {
      isBack[position] = false;
      return idle;
    }
    const catchesAt = rules.details.catches[position === 0 ? 0 : 1];
    if (catchesAt === null) return { ...idle, x: 1 };
    const missing = catchesAt - readDial(pawn);
    if (!isHasty || missing < -overshoot) isBack[position] = true;
    if (!isBack[position]) return { ...idle, x: 1 };
    if (Math.abs(missing) < 1.2) return idle;
    // Slowly now, or it goes past again.
    const isFar = Math.abs(missing) > 4 && missing > 0;
    const isTap = isFar || step % (tap.steps + tap.rest) < tap.steps;
    return isTap ? { ...idle, x: Math.sign(missing) } : idle;
  }

  return {
    rules,
    isBack: () => isBack[star] ?? false,
    steer: (pawns: readonly Pawn[], step: number): Input[] =>
      pawns.map((pawn, position) => turn(pawn, position, step)),
  };
}

/** When the star turns around, and when each of its bolts springs open. */
function rehearse(star: 0 | 1) {
  const { rules, steer, isBack } = perform(star);
  let { pawns } = rules;
  let turnsBackAt: number | undefined;
  const bolts: number[] = [];
  for (let step = 1; rules.details.wins.length === 0; step++) {
    pawns = rules.step(pawns, steer(pawns, step), step);
    if (isBack()) turnsBackAt ??= step;
    const { count = 0 } = rules.details.opened[star] ?? {};
    if (count > bolts.length) bolts.push(step);
  }
  return { turnsBackAt: turnsBackAt ?? 0, bolts };
}
