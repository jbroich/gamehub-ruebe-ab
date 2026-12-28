import {
  createNightWatchmanRules,
  findBeam,
  isLit,
  listObstacles,
  nightWatchman,
  type NightWatchmanDetails,
  type Place,
  watchAt,
} from "../../../shared/minigames/night-watchman.ts";
import {
  bodyRadius,
  idle,
  type Obstacle,
  type Pawn,
} from "../../../shared/movement.ts";
import { createRandom } from "../../../shared/random.ts";
import type { Demo, DemoCaption, DemoRound } from "../minigame.ts";
import { steerTo } from "../steer-to.ts";

/**
 * By the number of figures and the position of the star: he wakes up while
 * everybody is on their way, sees somebody, and then sleeps for long enough.
 * Found by trying all of them.
 */
const seeds: Readonly<Record<number, readonly number[]>> = {
  2: [162, 303],
  3: [175, 88, 441],
  4: [625, 425, 611, 303],
  5: [103, 467, 325, 325, 612],
  6: [240, 285, 173, 303, 60, 612],
};
const longest = 360;
/** Nobody reads faster than that, in steps. */
const shortestCaption = 48;

export const nightWatchmanDemo: Demo = {
  start(figureCount, own) {
    const star = Math.max(0, own);
    const create = () =>
      createNightPlay(figureCount, star, seeds[figureCount]?.[star] ?? 1);
    // What happens when is only known after it has been played once.
    return { ...create(), captions: findCaptions(create()) };
  },
};

type Play = Omit<DemoRound, "captions">;

/** @param seed Only another one for whoever looks for a good one. */
function createNightPlay(
  figureCount: number,
  star: number,
  seed: number,
): Play {
  const rules = createNightWatchmanRules({
    figureCount,
    random: createRandom(seed),
  });
  // Somebody has to be caught, or nobody would understand the light.
  const reckless = star === 0 ? 1 : 0;
  const { box, startX, exitX } = nightWatchman;

  return {
    rules,
    star,
    length: longest,
    steer(pawns: readonly Pawn[], step) {
      const { cover, thieves, watch } = rules.details as NightWatchmanDetails;
      const { state } = watchAt(watch, step);
      const obstacles = listObstacles(cover);
      return pawns.map((pawn, position) => {
        const begins = position === star ? 14 : 24 + position * 9;
        const isWaiting = state !== "ASLEEP" && position !== reckless;
        if (step < begins || isWaiting) return idle;
        const isSeen = isLit(pawn, findBeam(watch, step), cover);
        if (isSeen && position !== reckless) return idle;
        const { hasLoot = false, bags = 0 } = thieves[position] ?? {};
        // Safe outside, and in the mood for some nonsense.
        if (bags > 0) return { ...idle, shove: step % 24 < 4 };
        const goal = hasLoot
          ? { x: startX, z: pawn.z }
          : { x: box.x - 1, z: 0 };
        const input = steerTo(pawn, goAround(pawn, goal, obstacles), 0.15);
        // On the last few meters, nobody cares about the noise anymore.
        const isAlmostOut = hasLoot && pawn.x < exitX + 1.6;
        return { ...input, jump: isAlmostOut && position === star };
      });
    },
  };
}

/** Every caption begins with what it is about. */
function findCaptions({ rules, star, steer, length }: Play): DemoCaption[] {
  const captions: DemoCaption[] = [
    { from: 0, text: "Schleich zur Kasse, solange er schläft" },
  ];
  const tell = (count: number, step: number, text: string) => {
    if (captions.length !== count) return;
    const earliest = (captions.at(-1)?.from ?? 0) + shortestCaption;
    captions.push({ from: Math.max(step, earliest), text });
  };
  let { pawns } = rules;
  for (let step = 1; step <= length; step++) {
    pawns = rules.step(pawns, steer(pawns, step), step);
    const { watch, thieves } = rules.details as NightWatchmanDetails;
    if (watchAt(watch, step).state !== "ASLEEP") {
      tell(1, step, "Er wacht auf: loslassen und erstarren!");
    }
    if (thieves.some(({ catches }) => catches > 0)) {
      tell(2, step, "Wer im Licht zuckt, fliegt raus");
    }
    if (thieves[star]?.hasLoot) {
      tell(3, step, "Mit dem Sack zurück zum Ausgang");
    }
  }
  return captions;
}

/** The goal, or next to whatever is in the way right now. */
function goAround(
  pawn: Place,
  goal: Place,
  obstacles: readonly Obstacle[],
): Place {
  const ahead = Math.sign(goal.x - pawn.x);
  const next = obstacles.find(({ x, z, halfWidth, halfDepth }) => {
    const gap = (x - pawn.x) * ahead - halfWidth;
    const isAhead = gap > -2 * halfWidth - 0.4 && gap < 1.3;
    const isBox = x === nightWatchman.box.x;
    const reach = halfDepth + bodyRadius + 0.15;
    return !isBox && isAhead && Math.abs(pawn.z - z) < reach;
  });
  if (!next) {
    // Straight ahead, and only to the side at the end.
    const isClose = Math.abs(goal.x - pawn.x) < 2;
    return { x: goal.x, z: isClose ? goal.z : pawn.z };
  }
  const side = pawn.z < next.z ? -1 : 1;
  const z = next.z + side * (next.halfDepth + bodyRadius + 0.3);
  const isBeside = Math.abs(pawn.z - z) < 0.35;
  return { x: isBeside ? goal.x : pawn.x, z };
}
