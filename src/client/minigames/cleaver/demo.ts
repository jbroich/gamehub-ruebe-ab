import {
  type Blow,
  cleaver,
  type CleaverDetails,
  createCleaverRules,
  isSliced,
  readState,
} from "../../../shared/minigames/cleaver.ts";
import {
  bodyRadius,
  idle,
  type Input,
  type Pawn,
  stepsPerSecond,
} from "../../../shared/movement.ts";
import type { Demo, DemoCaption } from "../minigame.ts";

interface Place {
  readonly x: number;
  readonly z: number;
}

type Steer = (pawns: readonly Pawn[], step: number) => Input[];

/** From the key until the blade is in the wood, in seconds. */
const blowSeconds =
  (cleaver.announceSteps + cleaver.fallSteps) / stepsPerSecond;
/** Along the front, where the cleaver does not look at first. */
const heroZ = 2;
/** This one runs right into it. */
const rookieZ = -1;
const rookieStarts = 22;
const longestDemo = 330;
/** Until whoever was hit is back again. */
const epilogueSteps = 55;
/** Long enough to see how it counts. */
const breatherSteps = 38;

/**
 * One of them brings a flag home, and is hit the next time. Another one is hit
 * right away. Whoever sits on the cleaver sees the same story from above.
 */
export const cleaverDemo: Demo = {
  start(figureCount, own) {
    const star = Math.max(0, own);
    const create = () => createCleaverRules({ figureCount });
    const { board } = create();
    const isLeader = board.isLeader(star);
    const hero = isLeader ? board.leaderCount : star;
    const leader = isLeader ? star : 0;
    const story = rehearse(figureCount, leader, hero);
    const rules = create();
    return {
      rules,
      star,
      steer: createScript(rules, leader, hero),
      length: story.end,
      captions: isLeader ? tellFromAbove(story) : tellFromBelow(story),
    };
  },
};

interface Story {
  readonly firstBlow: number;
  readonly takes: number;
  readonly brings: number;
  readonly lastBlow: number;
  readonly end: number;
}

function tellFromAbove(story: Story): DemoCaption[] {
  return [
    { from: 0, text: "Fahr dahin, wo sie gleich sind" },
    { from: story.firstBlow, text: "Früh zuschlagen: Das Beil holt erst aus" },
    { from: story.brings, text: "Mist, ein Fähnchen für das Gemüse" },
    { from: story.lastBlow, text: "Zack! Das kostet sie den ganzen Weg" },
  ];
}

function tellFromBelow(story: Story): DemoCaption[] {
  return [
    { from: 0, text: "Renn am Beil vorbei zum Käse" },
    { from: story.takes, text: "Fähnchen geschnappt, jetzt zurück" },
    { from: story.brings, text: "Auf dem Handtuch zählt es" },
    { from: story.lastBlow, text: "Roter Rahmen? Zu spät. Noch mal von vorn" },
  ];
}

/** Everything always happens in the same step, so once is enough to know it. */
function rehearse(figureCount: number, leader: number, hero: number): Story {
  const rules = createCleaverRules({ figureCount });
  const steer = createScript(rules, leader, hero);
  let { pawns } = rules;
  let [takes, brings] = [longestDemo, longestDemo];
  const blows: Blow[] = [];
  let step = 0;
  const isDone = () => blows.some(({ hits }) => hits.includes(hero));
  while (step < longestDemo && !isDone()) {
    step++;
    const before = pawns[hero];
    pawns = rules.step(pawns, steer(pawns, step), step);
    const now = pawns[hero];
    if (now?.loot && !before?.loot) takes = step;
    if (before?.loot && !now?.loot) brings = step;
    const latest = (rules.details as CleaverDetails).blows.at(-1);
    if (latest?.step === step) blows.push(latest);
  }
  const announced = cleaver.announceSteps + cleaver.fallSteps;
  return {
    firstBlow: (blows[0]?.step ?? step) - announced,
    takes,
    brings,
    lastBlow: step - announced + 4,
    end: Math.min(longestDemo, step + epilogueSteps),
  };
}

function createScript(
  { board }: ReturnType<typeof createCleaverRules>,
  leader: number,
  hero: number,
): Steer {
  const { plan, leaderCount } = board;
  const rookie = hero === leaderCount ? hero + 1 : leaderCount;
  const middle = plan.halfWidth * 0.08;
  let hadLoot = false;
  let restsUntil = 0;

  /** Waits where somebody is going to be. */
  function lead(me: Pawn, pawns: readonly Pawn[], hasHitRookie: boolean) {
    const prey = pawns[hasHitRookie ? hero : rookie];
    const place = hasHitRookie
      ? { x: -middle, z: heroZ - 0.6 }
      : { x: middle, z: rookieZ };
    const isWanted =
      prey &&
      !isSliced(prey) &&
      // With a flag in the hands, they are let go this time.
      !prey.loot &&
      prey.velocityX > 3 &&
      Math.abs(prey.z - me.z) < cleaver.blade.halfDepth;
    const isDue =
      isWanted && Math.abs(prey.x + prey.velocityX * blowSeconds - me.x) < 0.25;
    const canStrike = readState(me) === "HANGING";
    const hasReturned = !hasHitRookie || board.details.flags > 0;
    if (isDue && canStrike && hasReturned) return { ...idle, jump: true };
    return canStrike ? walkTo(me, place) : idle;
  }

  function run(me: Pawn, z: number): Input {
    const edge = plan.halfWidth - bodyRadius;
    // First to the own line, then along it.
    const isBeside = Math.abs(me.z - z) > 0.4;
    const x = me.loot ? -edge : edge;
    return walkTo(me, { x: isBeside ? me.x + Math.sign(x) : x, z });
  }

  return (pawns, step) => {
    const hasLoot = pawns[hero]?.loot !== undefined;
    if (hadLoot && !hasLoot) restsUntil = step + breatherSteps;
    hadLoot = hasLoot;
    return pawns.map((me, position) => {
      const hasHitRookie = board.details.hits > 0;
      if (position === leader) return lead(me, pawns, hasHitRookie);
      if (position < leaderCount) {
        return walkTo(me, { x: plan.flagX - 1.2, z: -1.4 });
      }
      if (position === hero) return step < restsUntil ? idle : run(me, heroZ);
      const isRunning = position === rookie && !hasHitRookie;
      return isRunning && step > rookieStarts ? run(me, rookieZ) : idle;
    });
  };
}

/** With nothing but the eight directions that keys know. */
function walkTo({ x, z }: Pawn, goal: Place): Input {
  const way = { x: goal.x - x, z: goal.z - z };
  const signOf = (missing: number) =>
    Math.abs(missing) < 0.15 ? 0 : Math.sign(missing);
  return { ...idle, x: signOf(way.x), z: signOf(way.z) };
}
