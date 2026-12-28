import {
  bayCount,
  createStocktakingRules,
  findBay,
  findBayCenter,
  findBayOf,
  findSchedule,
  type Shelf,
  stocktaking,
} from "../../../shared/minigames/stocktaking.ts";
import { idle, type Input, type Pawn } from "../../../shared/movement.ts";
import { createRandom } from "../../../shared/random.ts";
import type { Demo } from "../minigame.ts";

/** Until the star runs once the shutter is up again, in steps. */
const slowness = 12;
/** Nobody else goes before that, so that the star is the first one. */
const rivalsFrom = 50;
/** A bit less than a shove reaches. */
const shoveRange = 1.5;

/** Whoever waits shifts from one foot to the other. All but the star. */
function fidget(step: number, habit: number): Input {
  const beat = (step + habit * 11) % 36;
  return { ...idle, x: beat < 3 ? 1 : beat >= 18 && beat < 21 ? -1 : 0 };
}

function walkTo(pawn: Pawn, x: number, z: number): Input {
  const turn = (way: number) => (Math.abs(way) < 0.25 ? 0 : Math.sign(way));
  return { ...idle, x: turn(x - pawn.x), z: turn(z - pawn.z) };
}

/**
 * The star knows what is new, is there first and shoves the next one out again.
 * Others stand in front of the wrong bay.
 */
export const demo: Demo = {
  start(figureCount, own) {
    const star = Math.max(0, own);
    return perform(figureCount, star, findSeed(figureCount, star));
  },
};

const knownSeeds = new Map<string, number>();

/**
 * Where everybody stands and what is new is up to chance. Not every time, that
 * tells a good story, so this looks for one that does.
 */
function findSeed(figureCount: number, star: number): number {
  const key = `${figureCount} ${star}`;
  let seed = knownSeeds.get(key) ?? 0;
  while (!knownSeeds.has(key)) {
    seed++;
    const { rules, steer, length } = perform(figureCount, star, seed);
    let { pawns } = rules;
    /** Where it waits until the shutter is up again. */
    const start = findBay(pawns[star] as Pawn);
    for (let step = 1; step <= length; step++) {
      pawns = rules.step(pawns, steer(pawns, step), step);
    }
    const { points = [], place = 0 } = rules.details.solution ?? {};
    const best = points.filter((earned) => earned === points[star]);
    const isGood =
      points[star] === stocktaking.points[0] &&
      best.length === 1 &&
      // It has to run, or nobody learns anything.
      start !== findBayOf(place) &&
      points[findVictim(figureCount, star)] === 0;
    if (isGood || seed > 60) knownSeeds.set(key, seed);
  }
  return seed;
}

/** Whoever comes second, and not for long. */
const findVictim = (figureCount: number, star: number) =>
  (star + (figureCount > 2 ? 2 : 1)) % figureCount;

function perform(figureCount: number, star: number, seed: number) {
  const rules = createStocktakingRules({
    figureCount,
    random: createRandom(seed),
  });
  const { closesAt, reopensAt, endsAt, leavesAt } = findSchedule(
    rules.details.round,
  );
  const victim = findVictim(figureCount, star);
  let known: Shelf = [];
  let hasShoved = false;

  function steerStar(pawn: Pawn, rival: Pawn, bay: number, x: number): Input {
    const isClose =
      Math.hypot(rival.x - pawn.x, rival.z - pawn.z) < shoveRange &&
      findBay(rival) === bay &&
      findBay(pawn) === bay;
    if (!isClose || hasShoved) return walkTo(pawn, x, 0);
    hasShoved = true;
    return { ...idle, x: Math.sign(rival.x - pawn.x), shove: true };
  }

  return {
    rules,
    star,
    length: leavesAt,
    captions: [
      { from: 0, text: "Merk dir, was wo steht" },
      { from: closesAt - 24, text: "Rollladen zu, und einer tauscht was aus" },
      { from: reopensAt + 6, text: "Was ist neu? Lauf vor das Fach!" },
      { from: endsAt, text: "Wer zuerst da war, kriegt am meisten" },
    ],
    steer(pawns: readonly Pawn[], step: number): Input[] {
      const { before, after } = rules.details;
      known = before ?? known;
      const place = after?.findIndex((good, index) => good !== known[index]);
      const bay = place === undefined ? undefined : findBayOf(place);
      return pawns.map((pawn, position) => {
        /** In the order in which they do something, beginning with the star. */
        const habit = (position - star + figureCount) % figureCount;
        const since = step - reopensAt;
        if (bay === undefined || since < slowness * (habit + 1)) {
          return position === star ? idle : fidget(step, habit);
        }
        // Closer to the wall, so that a shove goes out of the bay.
        const side = bay < bayCount / 2 ? -0.6 : 0.6;
        const x = findBayCenter(bay);
        if (position === star) {
          return steerStar(pawn, pawns[victim] ?? pawn, bay, x + side);
        }
        if (position !== victim && habit % 2 === 1) {
          const wrong = findBayCenter(bay > 1 ? bay - 1 : bay + 1);
          return walkTo(pawn, wrong, (habit - 2) * 0.6);
        }
        // Everybody else comes later, and whoever was shoved gives up.
        const isWaiting =
          since < rivalsFrom || (position === victim && hasShoved);
        if (isWaiting) return idle;
        return walkTo(pawn, x - side, position === victim ? 0 : 1.1);
      });
    },
  };
}
