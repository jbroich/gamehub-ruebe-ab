// Heiße Knolle: a fire spits out a potato that glows hotter and hotter. Whoever
// has it is faster than everybody else, and gets rid of it by touching somebody.
// Nobody is ever out: having it costs a little, being there when it bursts costs
// a lot, and the next one always goes to whoever got away with the least.

import {
  bodyRadius,
  createPawn,
  movePawns,
  type Obstacle,
  round,
  stepsPerSecond,
  type Arena,
  type Input,
  type MovePawns,
  type Pawn,
} from "../movement.ts";
import { drawInteger } from "../random.ts";
import { findDistance, type Place } from "./circle.ts";
import { growField } from "./field-size.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";
import { findShover } from "./shove-watch.ts";

/** Every number of the rules. Lengths are in meters. */
export const hotPotato = {
  /** One batch after the other. With many figures, it consists of two potatoes. */
  batchCount: 4,
  /** So many figures and more need two of them, or most would only watch. */
  crowd: 5,
  /** Until then, the fire only crackles, and everybody may look around. */
  firstStep: 0.9 * stepsPerSecond,
  /** From the fire into somebody's hands. */
  flySteps: 28,
  /** It never bursts before that, and always before the second one. */
  leastBurnSteps: 5 * stepsPerSecond,
  mostBurnSteps: 8 * stepsPerSecond,
  /** After the last one of a batch has burst, everybody needs a moment. */
  pauseSteps: 1.1 * stepsPerSecond,
  /** Compared to whoever has it. Otherwise nobody would ever be caught. */
  paceWithout: 0.87,
  /** Closer than this, two bodies touch. A bit more than it looks. */
  touchDistance: 2 * bodyRadius + 0.16,
  /** Whoever gets it needs so long to understand what they have there. */
  startledSteps: 24,
  /** What a whole second with it costs, */
  heatPerSecond: 10,
  /** and what it costs to have it for too long. In degrees. */
  burstHeat: 50,
  /** Up it goes, in meters per second, */
  burstSpeed: 14,
  /** and nobody is on their feet again earlier than this. */
  dazedSteps: 40,
  /** Whoever stands this close gets some of the mash. */
  splashReach: 2.4,
  splashSpeed: 7,
  splashSteps: 14,
} as const;

/** From somebody to somebody else, or out of the fire. */
export interface Pass {
  readonly step: number;
  readonly to: number;
  readonly from?: number;
}

export interface Burst {
  readonly step: number;
  readonly position: number;
  /** Who else got some of it. */
  readonly splashed: readonly number[];
}

export interface Potato {
  readonly id: number;
  /** In this step it leaves the fire. The first pass is where it lands. */
  readonly spitAt: number;
  readonly passes: readonly Pass[];
  readonly burst?: Burst;
}

/** What pages have to know. When a potato bursts is nothing they may know. */
export interface HotPotatoDetails {
  readonly figureCount: number;
  /** Counted from 0. */
  readonly batch: number;
  /** Those of this batch, and those of the one before. */
  readonly potatoes: readonly Potato[];
  /** In degrees, by the position of the pawns. Whoever has the fewest wins. */
  readonly heat: readonly number[];
  readonly isOver?: true;
}

export interface Yard {
  readonly halfWidth: number;
  readonly halfDepth: number;
  /** The first one is the fire, all others are sacks. */
  readonly obstacles: readonly Obstacle[];
}

const fire = { x: 0, z: 0, halfWidth: 0.8, halfDepth: 0.8, height: 1 } as const;
const sacks = { halfWidth: 0.75, halfDepth: 0.55, height: 1.1 } as const;
/** In shares of the yard. Everybody fits through between them and the walls. */
const sackPlaces: Readonly<Record<"few" | "crowd", readonly Place[]>> = {
  few: [
    { x: -0.52, z: 0.24 },
    { x: 0.52, z: -0.24 },
  ],
  crowd: [
    { x: -0.4, z: -0.3 },
    { x: 0.4, z: 0.3 },
    { x: -0.69, z: 0.27 },
    { x: 0.69, z: -0.27 },
  ],
};

export function findYard(figureCount: number): Yard {
  const { halfWidth, halfDepth } = growField(
    { halfWidth: 5.9, halfDepth: 3.9 },
    figureCount,
  );
  const places = sackPlaces[figureCount >= hotPotato.crowd ? "crowd" : "few"];
  return {
    halfWidth,
    halfDepth,
    obstacles: [
      fire,
      ...places.map(({ x, z }) => ({
        ...sacks,
        x: round(x * halfWidth),
        z: round(z * halfDepth),
      })),
    ],
  };
}

export function countPotatoes(figureCount: number): number {
  return figureCount >= hotPotato.crowd ? 2 : 1;
}

/** The longest that a game can take. */
export const lastStep =
  hotPotato.firstStep +
  hotPotato.batchCount *
    (hotPotato.flySteps + hotPotato.mostBurnSteps + hotPotato.pauseSteps);

export function landsAt({ passes, spitAt }: Potato): number {
  return passes[0]?.step ?? spitAt + hotPotato.flySteps;
}

/** The latest pass that anybody can see in this step, also while it flies. */
export function findPass(potato: Potato, step = Infinity): Pass | undefined {
  return potato.passes.findLast((pass) => pass.step <= step);
}

/** Who has it, or who had it when it burst. Nobody as long as it flies. */
export function findHolder(
  potato: Potato,
  step = Infinity,
): number | undefined {
  return findPass(potato, step)?.to;
}

export function hasBurst({ burst }: Potato, step = Infinity): boolean {
  return burst !== undefined && burst.step <= step;
}

/** The potato that somebody has to get rid of. */
export function findPotatoOf(
  { potatoes }: HotPotatoDetails,
  position: number,
  step = Infinity,
): Potato | undefined {
  return potatoes.find(
    (potato) =>
      !hasBurst(potato, step) && findHolder(potato, step) === position,
  );
}

/**
 * How hot it is, from 0 to 1, by nothing but its age. From 1 on, it may burst at
 * any moment, and whoever looks at it cannot find out when.
 */
export function findGlow(potato: Potato, step: number): number {
  const age = step - landsAt(potato);
  return Math.min(1, Math.max(0, age / hotPotato.leastBurnSteps));
}

/** The yard, and who has which potato. */
export class PotatoYard {
  readonly plan: Yard;
  /** Whatever the server says from now on, this is what counts. */
  details: HotPotatoDetails;
  readonly #arena: Arena;

  constructor(details: HotPotatoDetails) {
    this.details = details;
    this.plan = findYard(details.figureCount);
    this.#arena = { ...this.plan, edge: "WALL" };
  }

  /** Who touched whom is up to the rules. Pages only know who is faster. */
  readonly move: MovePawns = (pawns, inputs, step) => {
    const paced = pawns.map((_, position): Input => {
      const input = inputs[position];
      if (!input) return { x: 0, z: 0, jump: false, shove: false };
      const isFast = findPotatoOf(this.details, position, step) !== undefined;
      const length = Math.max(1, Math.sqrt(input.x ** 2 + input.z ** 2));
      const share = (isFast ? 1 : hotPotato.paceWithout) / length;
      const { x, z } = input;
      return { ...input, x: x * share, z: z * share, jump: false };
    });
    return movePawns(pawns, paced, this.#arena);
  };
}

/** Around the fire, and nobody inside of a sack. */
export function createHotPotatoPawns(figureCount: number): Pawn[] {
  return Array.from({ length: figureCount }, (_, position) => {
    const angle = ((position + 0.5) / figureCount) * 2 * Math.PI;
    const [x, z] = [-Math.cos(angle), Math.sin(angle)];
    const pawn = createPawn(x * 1.7, z * 2.5);
    return { ...pawn, facingX: round(-x), facingZ: round(-z) };
  });
}

/** What only the server knows about a potato. */
interface Fuse {
  readonly id: number;
  readonly burstsAt: number;
}

export function createHotPotatoRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & {
  readonly yard: PotatoYard;
  readonly details: HotPotatoDetails;
} {
  const everybody = Array.from({ length: figureCount }, (_, index) => index);
  const yard = new PotatoYard({
    figureCount,
    batch: 0,
    potatoes: [],
    heat: everybody.map(() => 0),
  });
  const { leastBurnSteps, mostBurnSteps, flySteps } = hotPotato;
  /** Drawn before anything else, and never told to anybody. */
  const burns = Array.from(
    { length: hotPotato.batchCount * countPotatoes(figureCount) },
    () => drawInteger(random, leastBurnSteps, mostBurnSteps),
  );
  /** Whoever comes first here gets a potato if several are equally cold. */
  const order = everybody
    .map((position) => ({ position, key: random() }))
    .toSorted((one, other) => one.key - other.key)
    .map(({ position }) => position);
  const heldSteps = everybody.map(() => 0);
  const burstCounts = everybody.map(() => 0);
  let fuses: Fuse[] = [];
  let isGameOver = false;
  let nextBatchAt = hotPotato.firstStep;

  function change(news: Partial<HotPotatoDetails>): void {
    yard.details = { ...yard.details, ...news };
  }

  function replace(potato: Potato): void {
    change({
      potatoes: yard.details.potatoes.map((one) =>
        one.id === potato.id ? potato : one,
      ),
    });
  }

  /** The fire is fair: it goes to whoever had the least of it so far. */
  function spit(batch: number, step: number): void {
    const { heat, potatoes } = yard.details;
    const coldest = order.toSorted(
      (one, other) => (heat[one] ?? 0) - (heat[other] ?? 0),
    );
    const count = countPotatoes(figureCount);
    const fresh = coldest.slice(0, count).map((to, index): Potato => {
      const id = batch * count + index;
      const landing = step + flySteps;
      fuses.push({ id, burstsAt: landing + (burns[id] ?? mostBurnSteps) });
      return { id, spitAt: step, passes: [{ step: landing, to }] };
    });
    // Those before still lie around in pieces.
    change({ batch, potatoes: [...potatoes.slice(-count), ...fresh] });
  }

  function heatUp(): void {
    const heat = everybody.map((position) => {
      const seconds = Math.floor((heldSteps[position] ?? 0) / stepsPerSecond);
      const bursts = burstCounts[position] ?? 0;
      return hotPotato.heatPerSecond * seconds + hotPotato.burstHeat * bursts;
    });
    const hasChanged = heat.some((one, at) => one !== yard.details.heat[at]);
    if (hasChanged) change({ heat });
  }

  /** Whom somebody with a potato touches or shoves in this step. */
  function findVictim(
    holder: number,
    before: readonly Pawn[],
    pawns: readonly Pawn[],
    input: Input | undefined,
    step: number,
  ): number | undefined {
    const me = pawns[holder] as Pawn;
    const touched = everybody.flatMap((position) => {
      if (position === holder) return [];
      if (findPotatoOf(yard.details, position, step)) return [];
      const pawn = pawns[position] as Pawn;
      // Whoever has just been blown up has had enough.
      if (pawn.y > 0) return [];
      const seen = input?.seenPawns?.[position] ?? pawn;
      const distance = Math.min(findDistance(me, pawn), findDistance(me, seen));
      const isShoved =
        findShover(before[position], pawn) === holder ||
        findShover(before[holder], me) === position ||
        pawn.nudgedBy === holder ||
        me.nudgedBy === position;
      const isTouched = isShoved || distance < hotPotato.touchDistance;
      return isTouched ? [{ position, distance }] : [];
    });
    return touched.toSorted((one, other) => one.distance - other.distance)[0]
      ?.position;
  }

  function burst(potato: Potato, pawns: Pawn[], step: number): void {
    const position = findHolder(potato, step);
    if (position === undefined) return;
    const { burstSpeed, dazedSteps, splashReach, splashSpeed, splashSteps } =
      hotPotato;
    const middle = pawns[position] as Pawn;
    const splashed = everybody.filter((other) => {
      const pawn = pawns[other] as Pawn;
      const isClose = findDistance(pawn, middle) < splashReach;
      return other !== position && isClose && pawn.y === 0;
    });
    for (const other of splashed) {
      const pawn = pawns[other] as Pawn;
      const distance = Math.max(0.01, findDistance(pawn, middle));
      pawns[other] = {
        ...pawn,
        velocityX: round(((pawn.x - middle.x) / distance) * splashSpeed),
        velocityZ: round(((pawn.z - middle.z) / distance) * splashSpeed),
        staggerSteps: Math.max(pawn.staggerSteps, splashSteps),
      };
    }
    pawns[position] = {
      ...middle,
      velocityX: 0,
      velocityY: burstSpeed,
      velocityZ: 0,
      staggerSteps: dazedSteps,
    };
    burstCounts[position] = (burstCounts[position] ?? 0) + 1;
    replace({ ...potato, burst: { step, position, splashed } });
    fuses = fuses.filter(({ id }) => id !== potato.id);
    if (fuses.length === 0) nextBatchAt = step + hotPotato.pauseSteps;
  }

  function handOver(
    potato: Potato,
    before: readonly Pawn[],
    pawns: Pawn[],
    inputs: readonly Input[],
    step: number,
  ): void {
    const holder = findHolder(potato, step);
    const since = findPass(potato, step)?.step ?? Infinity;
    if (holder === undefined) return;
    if (step < since + hotPotato.startledSteps) return;
    const victim = findVictim(holder, before, pawns, inputs[holder], step);
    if (victim === undefined) return;
    const pawn = pawns[victim] as Pawn;
    const isFlying = pawn.shovedBy !== undefined;
    pawns[victim] = {
      ...pawn,
      ...(!isFlying && { velocityX: 0, velocityZ: 0 }),
      staggerSteps: Math.max(pawn.staggerSteps, hotPotato.startledSteps),
    };
    const pass: Pass = { step, to: victim, from: holder };
    replace({ ...potato, passes: [...potato.passes, pass] });
  }

  return {
    yard,
    pawns: createHotPotatoPawns(figureCount),
    get details() {
      return yard.details;
    },
    step(pawns, inputs, step) {
      const moved = yard.move(pawns, inputs, step);
      if (isGameOver) return moved;
      const { batchCount } = hotPotato;
      const { batch, potatoes } = yard.details;
      const hasBegun = potatoes.length > 0;
      if (fuses.length === 0 && step >= nextBatchAt) {
        const next = hasBegun ? batch + 1 : 0;
        if (next < batchCount) spit(next, step);
        else {
          isGameOver = true;
          change({ isOver: true });
        }
        return moved;
      }
      for (const { id } of fuses) {
        const potato = yard.details.potatoes.find((one) => one.id === id);
        if (potato) handOver(potato, pawns, moved, inputs, step);
      }
      for (const position of everybody) {
        if (!findPotatoOf(yard.details, position, step)) continue;
        heldSteps[position] = (heldSteps[position] ?? 0) + 1;
      }
      for (const { id, burstsAt } of fuses) {
        const potato = yard.details.potatoes.find((one) => one.id === id);
        if (potato && step >= burstsAt) burst(potato, moved, step);
      }
      heatUp();
      return moved;
    },
    get isOver() {
      return isGameOver;
    },
    rank() {
      const { heat } = yard.details;
      return [...new Set(heat)]
        .toSorted((one, other) => one - other)
        .map((degrees) => everybody.filter((at) => heat[at] === degrees));
    },
  };
}
