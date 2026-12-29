import {
  type Insect,
  isSitting,
} from "../../../shared/minigames/cake-guests.ts";
import {
  type Cake,
  createFlySwatterRules,
  findStands,
  findWay,
  flySwatter,
  type Outcome,
  readSwatter,
} from "../../../shared/minigames/fly-swatter.ts";
import { idle, type Input, type Pawn } from "../../../shared/movement.ts";
import { createRandom } from "../../../shared/random.ts";
import type { Demo, DemoCaption, DemoRound } from "../minigame.ts";
import { steerTo } from "../steer-to.ts";

const star = 0;
/** What the star shows, one after the other. */
const tasks = ["FLY", "MISS", "WASP", "FLY"] as const;
type Task = (typeof tasks)[number];
/** First, everybody has to find the star. */
const calmSteps = 40;
/** By the number of figures. With these, everything happens in time. */
const seeds: Readonly<Record<number, number>> = {
  2: 4,
  3: 3,
  4: 3,
  5: 2,
  6: 2,
};

export const flySwatterDemo: Demo = {
  start(figureCount) {
    const seed = seeds[figureCount] ?? 1;
    const story = findStory(play(seed, figureCount));
    const captions = writeCaptions(story);
    return {
      ...play(seed, figureCount),
      star,
      captions,
      length: story.end + 50,
    };
  },
};

type Script = Pick<DemoRound, "rules" | "steer">;

/** What has to be told, and when it happens. */
export interface Story {
  readonly hit: number;
  readonly miss: number;
  readonly sting: number;
  /** When the star has hit something again. */
  readonly end: number;
}

export function play(seed: number, figureCount: number): Script {
  const rules = createFlySwatterRules({
    figureCount,
    random: createRandom(seed),
  });
  const { cake } = rules;
  const stands = findStands(figureCount);
  let done = 0;

  function steerStar(me: Pawn, step: number): Input {
    const { strike, outcome, swollen, cream } = readSwatter(me);
    if (strike === flySwatter.strike.falls && outcome === wanted(tasks[done])) {
      done++;
    }
    if (strike > 0 || step < calmSteps) return idle;
    const isAble = swollen === 0 && cream === 0;
    const task = tasks[done] ?? "FLY";
    if (task === "MISS") {
      // In a hurry, and right next to it.
      const isEmpty = cake.findBelow(me, step + 5).length === 0;
      const goal = findPrey(cake, me, "FLY", step);
      const isClose = goal && findWay(me, goal) < 1.9;
      if (isAble && isEmpty && isClose) return { ...idle, jump: true };
    }
    const goal = findPrey(cake, me, task === "WASP" ? "WASP" : "FLY", step);
    if (!goal) return idle;
    if (isAble && findWay(me, goal) < 0.4) return { ...idle, jump: true };
    return sneakTo(me, goal, step);
  }

  return {
    rules,
    steer: (pawns, step) =>
      pawns.map((me, position): Input => {
        if (position === star) return steerStar(me, step);
        const { strike, swollen, cream } = readSwatter(me);
        const stand = stands[position];
        if (strike > 0 || !stand) return idle;
        // They only look after the piece of the cake in front of them.
        const garden = { ...me, x: 0.6 * stand.x, z: 0.55 * stand.z };
        const goal = findPrey(cake, garden, "FLY", step);
        const isInReach = goal && findWay(garden, goal) < 2.4;
        const beat = step + 17 * position;
        if (!goal || !isInReach) {
          const aside = Math.floor(beat / 25) % 2 ? 0.7 : -0.7;
          return steerTo(me, { x: garden.x + aside, z: garden.z }, 0.3);
        }
        // And they are not as quick as the star.
        const isAwake = beat % 80 > 45;
        const isThere = findWay(me, goal) < 0.45;
        if (isThere && isAwake && swollen === 0 && cream === 0) {
          return { ...idle, jump: true };
        }
        return isThere ? idle : sneakTo(me, goal, step);
      }),
  };
}

function wanted(task: Task | undefined): Outcome {
  if (task === "WASP") return "STUNG";
  return task === "MISS" ? "MISS" : "HIT";
}

/** Fast at first, and with short taps as soon as the shadow is close. */
function sneakTo(me: Pawn, goal: Insect, step: number): Input {
  const isClose = findWay(me, goal) < 1.5;
  if (isClose && step % 6 > 2) return idle;
  const ahead = {
    x: me.x + 0.1 * me.velocityX,
    z: me.z + 0.1 * me.velocityZ,
  };
  return steerTo(ahead, goal, 0.2);
}

function findPrey(
  { details }: Cake,
  me: Pick<Pawn, "x" | "z">,
  kind: "FLY" | "WASP",
  step: number,
): Insect | undefined {
  const sitting = details.insects.filter((one) => isSitting(one, step));
  const wasps = sitting.filter((one) => one.kind === "WASP");
  const isSafe = (one: Insect) =>
    wasps.every((wasp) => findWay(wasp, one) > flySwatter.reach + 0.5);
  const [closest] = sitting
    .filter((one) =>
      kind === "WASP"
        ? one.kind === "WASP"
        : one.kind !== "WASP" && isSafe(one),
    )
    .toSorted((one, other) => findWay(me, one) - findWay(me, other));
  return closest;
}

/** Plays it once in advance, to find out when something has to be explained. */
export function findStory({ rules, steer }: Script): Story {
  let { pawns } = rules;
  const steps = { hit: 0, miss: 0, sting: 0, end: 0 };
  for (let step = 1; !steps.end && step < 420; step++) {
    pawns = rules.step(pawns, steer(pawns, step), step);
    const { strike, outcome } = readSwatter(pawns[star] as Pawn);
    if (strike !== flySwatter.strike.falls) continue;
    if (outcome === "MISS") steps.miss ||= step;
    if (outcome === "STUNG") steps.sting ||= step;
    if (outcome !== "HIT") continue;
    if (steps.sting) steps.end ||= step;
    steps.hit ||= step;
  }
  return steps;
}

function writeCaptions({ miss, sting, end }: Story): DemoCaption[] {
  return [
    { from: 0, text: "Langsam anschleichen, dann zuschlagen" },
    { from: miss - 8, text: "Daneben: Die Klatsche steckt fest" },
    { from: sting - 20, text: "Auf die Wespe: Die Hand schwillt an" },
    { from: end - 30, text: "Wer die meisten erwischt, gewinnt" },
  ].toSorted((one, other) => one.from - other.from);
}
