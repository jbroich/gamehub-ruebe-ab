import {
  columnCount,
  countAllSpares,
  foresee,
  judgePull,
  layerOf,
  listSafeSlots,
  slotCount,
  takeBarrel,
} from "../../../shared/minigames/barrel-stack.ts";
import {
  countKeys,
  createWobblyStackRules,
  handOf,
  isHopeless,
  type Course,
  type Situation,
} from "../../../shared/minigames/wobbly-stack.ts";
import { idle, type Input } from "../../../shared/movement.ts";
import { createRandom } from "../../../shared/random.ts";
import type { Demo, DemoRound } from "../minigame.ts";

/**
 * With these, whoever watches has the first turn, and leaves nothing but red with
 * their second pull. Then the other one has to take the last barrel at the bottom.
 */
const seeds = [15, 42] as const;
/** When the star points at a red one, has pulled something else, and has won. */
const changes = [42, 102, 194] as const;
/** Everything has come down by then, and the next stack is not there yet. */
const showLength = 284;
/** Everybody looks at the stack before they press the first key. */
const thinkingSteps = 22;
/** From one key to the next one. */
const pressing = 11;
/** So long, everybody sees where it would tip over. */
const showingSteps = 34;

export const wobblyStackDemo: Demo = {
  start(figureCount, own) {
    const star = own === 1 ? 1 : 0;
    const rules = createWobblyStackRules({
      figureCount,
      random: createRandom(seeds[star]),
    });
    return {
      rules,
      star,
      length: showLength,
      captions: [
        { from: 0, text: "Zieht abwechselnd ein Fass raus" },
        { from: changes[0], text: "Rot kippt immer. Finger weg!" },
        { from: changes[1], text: "Grün hält, Gelb gerade noch so" },
        { from: changes[2], text: "Nur noch Rot übrig? Pech gehabt!" },
      ],
      steer: steerBoth(rules.course),
    };
  },
};

/** Both know exactly what they do, or at least one of them. */
function steerBoth(course: Course): DemoRound["steer"] {
  let turnBegan = -1;
  /** Which barrels somebody goes to in this turn, one after the other. */
  let goals: number[] = [];
  let nextKeyAt = 0;
  return (pawns, step) => {
    const situation = course.at(step - 1);
    const { phase, turn, since } = situation;
    const pawn = pawns[turn];
    if (phase !== "CHOOSING" || !pawn) return [idle, idle];
    const { slot } = handOf(pawn, turn);
    if (since !== turnBegan) {
      turnBegan = since;
      goals = chooseGoals(situation, slot);
      nextKeyAt = step + thinkingSteps;
    }
    if (step < nextKeyAt) return [idle, idle];
    // Everybody has seen that one for long enough.
    if (goals.length > 1 && slot === goals[0]) goals.shift();
    const [goal = slot] = goals;
    const input =
      goal === slot ? { ...idle, jump: true } : pointTowards(slot, goal);
    const isAlmostThere = goals.length > 1 && countKeys(slot, goal) === 1;
    nextKeyAt = step + (isAlmostThere ? showingSteps : pressing);
    return [0, 1].map((position) => (position === turn ? input : idle));
  };
}

/** First of all, a look at a red one, and then whatever ends it the soonest. */
function chooseGoals(situation: Situation, slot: number): number[] {
  const { barrels, pullCount } = situation;
  if (isHopeless(situation)) return [slot];
  const byWay = (slots: readonly number[]) =>
    slots.toSorted(
      (one, other) => countKeys(slot, one) - countKeys(slot, other),
    );
  const pulls = byWay(listSafeSlots(barrels)).map((safe) => {
    const left = takeBarrel(barrels, safe);
    return { slot: safe, left, chance: foresee(left, slotCount) };
  });
  // Whoever can win does so. The other one does not notice what is coming.
  const [best] = pulls.toSorted(
    (one, other) =>
      one.chance - other.chance ||
      countAllSpares(one.left) - countAllSpares(other.left),
  );
  const goal = best?.slot ?? slot;
  if (pullCount > 0) return [goal];
  const red = byWay([...barrels.keys()]).find(
    (other) => barrels[other] && judgePull(barrels, other) === "FALLS",
  );
  return red === undefined ? [goal] : [red, goal];
}

function pointTowards(from: number, to: number): Input {
  const rows = layerOf(to) - layerOf(from);
  if (rows !== 0) return { ...idle, z: -Math.sign(rows) };
  return { ...idle, x: Math.sign((to % columnCount) - (from % columnCount)) };
}
