import {
  columnCount,
  layerOf,
  listSafeSlots,
} from "../../../shared/minigames/barrel-stack.ts";
import {
  createWobblyStackRules,
  findRisk,
  handOf,
  sideOf,
  type Situation,
} from "../../../shared/minigames/wobbly-stack.ts";
import { idle, type Input, type Pawn } from "../../../shared/movement.ts";
import { createRandom } from "../../../shared/random.ts";
import type { Demo } from "../minigame.ts";
import { judgeRisk } from "./stack-view.ts";

/**
 * With these, whoever watches has the first turn, on their own side. The captions
 * change when a barrel is pulled for the first time, when the star looks at a bad
 * one, and when the last turn begins.
 */
const shows = [
  { seed: 3, changes: [44, 119, 241], length: 360 },
  { seed: 4, changes: [47, 141, 241], length: 370 },
] as const;
/** Everybody looks at the stack before they press the first key. */
const thinkingSteps = 22;
/** From one key to the next one. */
const pressing = 11;
/** So long, everybody sees what the color of a barrel means. */
const showingSteps = 24;
/** In which turn the star has a look at a bad barrel, */
const lookAt = 2;
/** and in which one the other one does not look at all. */
const mistakeAt = 3;

export const wobblyStackDemo: Demo = {
  start(figureCount, own) {
    const star = own === 1 ? 1 : 0;
    const { seed, changes, length } = shows[star];
    const rules = createWobblyStackRules({
      figureCount,
      random: createRandom(seed),
    });
    const { course } = rules;
    let turnBegan = -1;
    /** Which barrels somebody goes to in this turn, one after the other. */
    let goals: number[] = [];
    let nextKeyAt = 0;

    return {
      rules,
      star,
      length,
      captions: [
        { from: 0, text: "Zieht abwechselnd ein Fass raus" },
        { from: changes[0], text: "Grün hält. Noch." },
        { from: changes[1], text: "Rot kippt, also such dir ein anderes" },
        { from: changes[2], text: "Bei wem der Stapel fällt, der verliert" },
      ],
      steer(pawns, step) {
        const situation = course.at(step - 1);
        const { phase, turn, since, pullCount } = situation;
        const pawn = pawns[turn];
        if (phase !== "CHOOSING" || !pawn) return [idle, idle];
        if (since !== turnBegan) {
          turnBegan = since;
          goals = chooseGoals(situation, pawn);
          nextKeyAt = step + thinkingSteps;
        }
        const input = step < nextKeyAt ? idle : press(pawn, situation);
        if (input !== idle) nextKeyAt = step + pressing;
        const { slot } = handOf(pawn, turn);
        if (goals.length > 1 && slot === goals[0] && step >= nextKeyAt) {
          goals.shift();
          nextKeyAt = step + showingSteps;
        }
        return [0, 1].map((position) => (position === turn ? input : idle));

        function press(hand: Pawn, now: Situation): Input {
          const from = handOf(hand, now.turn).slot;
          const [goal = from] = goals;
          if (goal !== from) return pointTowards(from, goal);
          if (goals.length > 1) return idle;
          const wanted = pullCount === mistakeAt ? "FALLS" : "HOLDS";
          const isDue = judgeRisk(now, from) === wanted;
          return isDue ? { ...idle, jump: true } : idle;
        }
      },
    };
  },
};

function chooseGoals(situation: Situation, pawn: Pawn): number[] {
  const { stack, turn, pullCount } = situation;
  const from = handOf(pawn, turn).slot;
  const byRisk = (slots: readonly number[]) =>
    slots.toSorted(
      (one, other) => findRisk(situation, one) - findRisk(situation, other),
    );
  const all = [...stack.barrels.keys()].filter((slot) => stack.barrels[slot]);
  const safe = byRisk(listSafeSlots(stack, sideOf(turn))).filter(
    (slot) => slot !== from,
  );
  const [best = from] = safe;
  const worst = byRisk(all).findLast((slot) => slot !== from) ?? from;
  if (pullCount === mistakeAt) return [worst];
  return pullCount === lookAt ? [worst, best] : [best];
}

function pointTowards(from: number, to: number): Input {
  const rows = layerOf(to) - layerOf(from);
  if (rows !== 0) return { ...idle, z: -Math.sign(rows) };
  return { ...idle, x: Math.sign((to % columnCount) - (from % columnCount)) };
}
