import type { Food, Rubbish } from "../../../shared/minigames/backyard.ts";
import {
  createRatRaceRules,
  ratBody,
  ratRace,
  readRat,
  type Yard,
} from "../../../shared/minigames/rat-race.ts";
import { idle, type Input, type Pawn } from "../../../shared/movement.ts";
import type { Demo, DemoCaption, DemoRound } from "../minigame.ts";

const star = 0;
/** Nobody wants to watch the whole race, so it begins shortly before the end. */
const startX = ratRace.length - 74;
/**
 * By the number of figures. In these yards, the star first has something yellow
 * in its lane and then a bin, there is cheese in reach, and it still wins.
 */
const seeds: Readonly<Record<number, number>> = {
  2: 254,
  3: 244,
  4: 406,
  5: 504,
  6: 111,
};

/** In meters, from the chest to the thing. */
const jumpDistance = 1.4;
/** Short enough that a rat changes the lane only once. */
const tapSteps = 4;
const restSteps = 3;
/** The others are not that good, or nobody could show how to win. */
const dreamEvery = 2;

export const ratRaceDemo: Demo = {
  start(figureCount) {
    const seed = seeds[figureCount] ?? 1;
    const { captions, length } = writeCaptions(play(seed, figureCount));
    return { ...play(seed, figureCount), star, captions, length };
  },
};

type Script = Pick<DemoRound, "rules" | "steer">;

/** What has to be told, and when it happens. */
export interface Story {
  readonly jump: number;
  readonly crash: number;
  readonly meal: number;
  readonly bite: number;
  readonly arrival: number;
  readonly hasWon: boolean;
}

export function play(seed: number, figureCount: number): Script {
  const rules = createRatRaceRules(
    // The rules draw nothing but the seed of the yard.
    { figureCount, random: () => seed / 2 ** 31 },
    startX,
  );
  const { yard } = rules;
  const fingers = rules.pawns.map(() => new Finger());
  let hasBitten = false;

  function steerStar(pawns: readonly Pawn[], step: number): Input {
    const me = pawns[star] as Pawn;
    const { lane, place, broken } = readRat(me);
    if (place > 0) return idle;
    const rows = listThingsAhead(yard, pawns, me, step);
    // Only the first bin comes as a surprise.
    const isSurprised = broken < 0;
    const goal = isSurprised ? lane : findLane(yard, rows, lane);
    const prey = pawns.some(
      (other, position) => position !== star && isPrey(me, other),
    );
    const shove = prey && !hasBitten && !isSurprised;
    hasBitten ||= shove;
    return {
      x: 0,
      z: fingers[star]?.press(goal - lane, step) ?? 0,
      jump: isJumpDue(rows, me),
      shove,
    };
  }

  return {
    rules,
    steer: (pawns, step) =>
      pawns.map((me, position): Input => {
        if (position === star) return steerStar(pawns, step);
        const { lane, place } = readRat(me);
        if (place > 0) return idle;
        const rows = listThingsAhead(yard, pawns, me, step);
        // Everybody dreams now and then, but never all of them at once.
        const [next] = rows;
        const isDreaming =
          next !== undefined && (next.id + position) % dreamEvery === 0;
        if (isDreaming) return idle;
        const goal = findLane(yard, rows, lane);
        return {
          ...idle,
          z: fingers[position]?.press(goal - lane, step) ?? 0,
          jump: isJumpDue(rows, me),
        };
      }),
  };
}

/** Plays it once in advance, to find out when something has to be explained. */
export function findStory({ rules, steer }: Script): Story {
  let { pawns } = rules;
  const steps = { jump: 0, crash: 0, meal: 0, bite: 0, arrival: 0 };
  for (let step = 1; !rules.isOver && step < 600; step++) {
    const inputs = steer(pawns, step);
    const before = readRat(pawns[star] as Pawn);
    pawns = rules.step(pawns, inputs, step);
    const pawn = pawns[star] as Pawn;
    const rat = readRat(pawn);
    if (inputs[star]?.jump) steps.jump ||= step;
    if (inputs[star]?.shove) steps.bite ||= step;
    if (rat.broken !== before.broken && pawn.velocityX < 0) {
      steps.crash ||= step;
    }
    if (rat.eaten !== before.eaten) steps.meal ||= step;
    if (rat.place > before.place) steps.arrival ||= step;
  }
  return { ...steps, hasWon: rules.rank()[0]?.includes(star) ?? false };
}

function writeCaptions(script: Script): {
  captions: DemoCaption[];
  length: number;
} {
  const { crash, meal, bite, arrival } = findStory(script);
  const captions = [
    { from: 0, text: "Alles, was gelb ist, überspringst du" },
    { from: crash - 6, text: "Um Tonnen musst du herum" },
    { from: meal - 4, text: "Käse macht die Ratte schnell" },
    { from: bite - 4, text: "Zubeißen bremst die anderen aus" },
    { from: arrival - 24, text: "Wer zuerst im Kanal ist, gewinnt" },
  ].toSorted((one, other) => one.from - other.from);
  return { captions, length: arrival + 45 };
}

/** Taps a key as often as it takes, like somebody with a real keyboard. */
class Finger {
  #side = 0;
  #since = -Infinity;

  press(missing: number, step: number): number {
    const age = step - this.#since;
    if (age < tapSteps) return this.#side;
    if (missing === 0 || age < tapSteps + restSteps) return 0;
    this.#side = Math.sign(missing);
    this.#since = step;
    return this.#side;
  }
}

/** Rubbish and cheese, the closest first. */
function listThingsAhead(
  yard: Yard,
  pawns: readonly Pawn[],
  { x }: Pawn,
  step: number,
): (Rubbish | Food)[] {
  const isAhead = (thing: { readonly x: number }) =>
    thing.x > x + 0.6 && thing.x < x + 12;
  return [
    ...yard.findRest(yard.rubbish.filter(isAhead), pawns, step),
    ...yard.findRest(yard.food.filter(isAhead), pawns, step),
  ].toSorted((one, other) => one.x - other.x);
}

/** Cheese first, if nothing is in front of it. Then the closest free lane. */
function findLane(
  yard: Yard,
  things: readonly (Rubbish | Food)[],
  own: number,
): number {
  const row = things.filter(({ x }) => x === things[0]?.x);
  const priceOf = (lane: number) => {
    const thing = row.find((one) => one.lane === lane);
    const way = Math.abs(lane - own);
    if (!thing) return way;
    if (!("kind" in thing)) return way - 2.5;
    return way + (thing.kind === "BIN" ? 20 : 0.5);
  };
  const lanes = Array.from({ length: yard.laneCount }, (_, lane) => lane);
  return lanes.reduce((best, lane) =>
    priceOf(lane) < priceOf(best) ? lane : best,
  );
}

function isJumpDue(things: readonly (Rubbish | Food)[], me: Pawn): boolean {
  const next = things.find(
    (thing) => "kind" in thing && thing.lane === readRat(me).lane,
  );
  if (!next || !("kind" in next) || next.kind === "BIN") return false;
  const gap = next.x - next.halfWidth - me.x - ratBody.chest;
  return me.y === 0 && gap < jumpDistance;
}

function isPrey(me: Pawn, other: Pawn): boolean {
  const way = Math.hypot(other.x - me.x, other.z - me.z);
  return way < ratRace.bite.reach - 0.2 && other.x > me.x - 0.3;
}
