import {
  createGuardDogRules,
  distanceBetween,
  guardDog,
} from "../../../shared/minigames/guard-dog.ts";
import type { Spot } from "../../../shared/minigames/leash.ts";
import { idle, type Input, type Pawn } from "../../../shared/movement.ts";
import type { Demo, DemoCaption } from "../minigame.ts";

type Steer = (pawns: readonly Pawn[], step: number) => Input[];

const longestDemo = 400;
const epilogueSteps = 50;
/** So long, the dog looks at everything first. */
const overtureSteps = 32;
/** Long enough to see how it counts. */
const breatherSteps = 26;
/** So many hang over the shoulder before somebody dares to run. */
const enoughLoot = 4;
const biteRange = 1.6;
/** So long after the first bite, the second one follows. */
const secondTry = 54;

/**
 * A dog falls for somebody who only wants to tease it, and runs into the end of
 * its chain. Meanwhile, the hero fills a barrow. The second time, it bites.
 */
export const guardDogDemo: Demo = {
  start(figureCount, own) {
    const star = Math.max(0, own);
    // Nothing in here depends on luck.
    const create = () =>
      createGuardDogRules({ figureCount, random: () => 0.3 });
    const { yard } = create();
    const isDog = yard.isDog(star);
    const cast = isDog
      ? { dog: star, thief: findThiefOf(yard.dogCount, star, figureCount) }
      : { dog: findDogOf(yard.dogCount, star, figureCount), thief: star };
    const story = rehearse(create(), cast);
    const rules = create();
    return {
      rules,
      star,
      steer: createScript(rules, cast),
      length: story.end,
      captions: isDog ? tellTheDog(story) : tellTheThief(story),
    };
  },
};

/** Who plays the two leading parts. */
interface Cast {
  readonly dog: number;
  readonly thief: number;
}

/** On the left, the left dog has to deal with the thieves on the left. */
function findDogOf(dogCount: number, thief: number, count: number): number {
  const isOnTheLeft = thief - dogCount < (count - dogCount) / 2;
  return isOnTheLeft ? 0 : dogCount - 1;
}

function findThiefOf(dogCount: number, dog: number, count: number): number {
  return dog === 0 ? dogCount : count - 1;
}

interface Story {
  readonly yank: number;
  readonly takes: number;
  readonly brings: number;
  readonly dodge: number;
  readonly bite: number;
  readonly end: number;
}

function tellTheDog(story: Story): DemoCaption[] {
  return [
    { from: 0, text: "Schnapp dir, wer Wurst klaut" },
    { from: story.yank - 6, text: "Ruck! Weiter reicht die Kette nicht" },
    { from: story.brings, text: "Die Wurst ist weg, das zählt für die Diebe" },
    { from: story.dodge, text: "Wer springt, den erwischst du nicht" },
    {
      from: story.bite - 6,
      text: "Zuschnappen, und alles fliegt durch die Luft",
    },
  ];
}

function tellTheThief(story: Story): DemoCaption[] {
  return [
    { from: 0, text: "Lauf zum Wurstbaum und bleib dort stehen" },
    { from: story.takes, text: "Jede Wurst mehr macht dich langsamer" },
    { from: story.brings, text: "Ab in die Schubkarre, erst da zählt es" },
    { from: story.dodge, text: "Im Sprung beißt er nur in die Luft" },
    { from: story.bite - 6, text: "Erwischt! Jetzt liegt alles im Dreck" },
  ];
}

type Rules = ReturnType<typeof createGuardDogRules>;

/** Everything always happens in the same step, so once is enough to know it. */
function rehearse(rules: Rules, cast: Cast): Story {
  const steer = createScript(rules, cast);
  let { pawns } = rules;
  const found = { yank: 0, takes: 0, brings: 0, dodge: 0, bite: 0 };
  let step = 0;
  while (step < longestDemo && found.bite === 0) {
    step++;
    const before = pawns;
    pawns = rules.step(pawns, steer(pawns, step), step);
    const [dog, thief] = [pawns[cast.dog], pawns[cast.thief]];
    const [had, has] = [before[cast.thief]?.loot ?? 0, thief?.loot ?? 0];
    if (!found.yank && (dog?.staggerSteps ?? 0) > 0) found.yank = step;
    if (!found.takes && has > 0) found.takes = step;
    if (!found.brings && had > has && thief?.staggerSteps === 0) {
      found.brings = step;
    }
    if (!found.dodge && (thief?.y ?? 0) > 0) found.dodge = step;
    if (thief?.staggerSteps === guardDog.biteSteps) found.bite = step;
  }
  return { ...found, end: Math.min(longestDemo, step + epilogueSteps) };
}

function createScript({ yard }: Rules, { dog, thief }: Cast): Steer {
  const { plan, dogCount } = yard;
  const anchor = yard.anchorOf(dog);
  const isLeft =
    (plan.anchors.length === 1 ? thief === dogCount : dog === 0) ||
    // In the middle of the front, both sides are equally far away.
    (plan.anchors.length === 1 && thief === dogCount + 1);
  const side = isLeft ? -1 : 1;
  const treeX = side * Math.max(...plan.trees.map(({ x }) => Math.abs(x)));
  const tree = plan.trees.find(({ x }) => x === treeX) as Spot;
  const barrow = plan.barrows[isLeft ? 0 : 1] as Spot;
  /** In front of the tree, so that everybody sees it. */
  const hideout = { x: tree.x + side * 0.5, z: tree.z + 1.05 };
  /** Just far enough away from the dog, and without a tree in between. */
  const teaseX = plan.anchors.length === 1 ? side * -3.6 : side;
  const tease = { x: anchor.x + teaseX, z: plan.halfDepth - 0.7 };
  const ambush = { x: tree.x - side * 1.35, z: tree.z + 0.6 };
  let hadLoot = false;
  let restsUntil = 0;
  let hasBrought = false;
  /** Once is enough. */
  let hasLearned = false;
  /** When the hero jumps, because the dog is right there. */
  let dodgesAt = Infinity;

  function runDog(me: Pawn, prey: Pawn, step: number): Input {
    if (!hasBrought) {
      hasLearned ||= me.staggerSteps > 0;
      return hasLearned ? idle : walkTo(me, tease, 0.2);
    }
    if ((yard.details.bites[dog] ?? 0) > 0) return idle;
    const isWorthIt = (prey.loot ?? 0) > 0;
    const isClose = distanceBetween(me, prey) < biteRange;
    if (isWorthIt && (isClose || dodgesAt < Infinity)) {
      dodgesAt = Math.min(dodgesAt, step + 1);
      // First into thin air, and once it is able to again, for real.
      const isDue = step === dodgesAt + 6 || step >= dodgesAt + secondTry;
      return isDue ? { ...walkTo(me, prey, 0), shove: true } : idle;
    }
    if (isWorthIt) return walkTo(me, prey, 0);
    return walkTo(me, ambush, 0.3);
  }

  function steal(me: Pawn): Input {
    const { loot = 0 } = me;
    if (loot >= enoughLoot) return walkTo(me, barrow, 0.3);
    return walkTo(me, hideout, 0.15);
  }

  return (pawns, step) => {
    const hero = pawns[thief];
    const hasLoot = (hero?.loot ?? 0) > 0;
    if (hadLoot && !hasLoot) {
      restsUntil = step + breatherSteps;
      hasBrought = true;
    }
    hadLoot = hasLoot;
    const rookie = thief === dogCount ? thief + 1 : dogCount;
    return pawns.map((me, position) => {
      if (position === dog && hero) {
        return step < overtureSteps ? idle : runDog(me, hero, step);
      }
      if (position === thief) {
        if (step === dodgesAt) return { ...idle, jump: true };
        return step < restsUntil ? idle : steal(me);
      }
      // Always in sight, never in reach.
      if (position === rookie) return walkTo(me, tease, 0.2);
      return idle;
    });
  };
}

/** With nothing but the eight directions that keys know. */
function walkTo({ x, z }: Pawn, goal: Spot, close: number): Input {
  const way = { x: goal.x - x, z: goal.z - z };
  const distance = Math.sqrt(way.x * way.x + way.z * way.z);
  if (distance <= close || distance === 0) return idle;
  return {
    ...idle,
    x: Math.round(way.x / distance) + 0,
    z: Math.round(way.z / distance) + 0,
  };
}
