// Fliegenklatsche: a huge cream cake, and whatever wants to sit on it. Everybody
// moves the shadow of a swatter over the cake and strikes. Pawns are the swatters,
// and whoever holds one stands somewhere around the cake.

import {
  createPawn,
  idle,
  round,
  stepsPerSecond,
  type Input,
  type MovePawns,
  type Pawn,
} from "../movement.ts";
import { drawFrom, drawInteger, type Random } from "../random.ts";
import { approach, roundVehicle } from "../vehicle.ts";
import {
  approachSteps,
  departureSteps,
  findInsect,
  type Insect,
  type InsectKind,
  insects,
  isCleaning,
  isSitting,
} from "./cake-guests.ts";
import { growField } from "./field-size.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";
import { sineOfTurns } from "./trigonometry.ts";

/** Every number of the rules. Lengths are in meters, times in steps. */
export const flySwatter = {
  duration: 32 * stepsPerSecond,
  /** For the end, all of them have told their friends. */
  swarmFrom: 25 * stepsPerSecond,
  /** The cake for four. It is wider than deep. */
  cake: { halfWidth: 5, halfDepth: 3.1 },
  /** Around the middle of the swatter. The ring on the cake is as large. */
  reach: 0.9,
  /** In meters per second. A short press is slow, and whoever is slow sneaks. */
  hover: { speed: 5.2, acceleration: 15, braking: 20 },
  /** From the key to the cream, how long it lies there, and until it is up. */
  strike: { falls: 5, lies: 7, lifts: 8 },
  /** Whoever hits nothing but cream has to pull the swatter out again. */
  stuck: 36,
  splash: { reach: 1.9, steps: 14 },
  clash: { reach: 1.1, steps: 14 },
  /** The hand of whoever hit a wasp is a balloon for so long. */
  sting: { steps: 75, speedShare: 0.55 },
  /** A key that was pressed too early waits for so many steps. */
  patience: 6,
  /** What a shadow does to an insect in every step. At 1, it leaves. */
  alarm: { reach: 1.4, still: 0.015, fast: 0.044, whileCleaning: 0.35 },
  /** A strike close by. */
  shock: { reach: 2.2, alarm: 0.55 },
  /** News that are older than this are never needed again. */
  memory: 90,
} as const;

export const outcomes = ["HIT", "MISS", "BLOCKED", "STUNG"] as const;
export type Outcome = (typeof outcomes)[number];

export interface Kill {
  readonly by: number;
  readonly step: number;
  readonly kind: InsectKind;
  readonly x: number;
  readonly z: number;
}

export interface Hole {
  readonly step: number;
  readonly x: number;
  readonly z: number;
}

export interface FlySwatterDetails {
  readonly figureCount: number;
  /** Everything that comes, sits, leaves or was just hit. */
  readonly insects: readonly Insect[];
  readonly kills: readonly Kill[];
  readonly holes: readonly Hole[];
}

export interface SwatterState {
  /** Since the key went down, or 0 while it hovers. */
  readonly strike: number;
  /** What the last strike was good for. */
  readonly outcome: Outcome | undefined;
  /** For how many more steps the hand is a balloon, */
  readonly swollen: number;
  /** there is cream in the eyes, */
  readonly cream: number;
  /** and a key waits that was pressed too early. */
  readonly wait: number;
  readonly isKeyDown: boolean;
}

export function readSwatter({ ride }: Pawn): SwatterState {
  const [strike = 0, outcome = 0, swollen = 0, cream = 0, wait = 0, key = 0] =
    ride?.marks ?? [];
  return {
    strike,
    outcome: outcomes[outcome - 1],
    swollen,
    cream,
    wait,
    isKeyDown: key > 0,
  };
}

function writeSwatter(pawn: Pawn, state: SwatterState): Pawn {
  const { strike, outcome, swollen, cream, wait, isKeyDown } = state;
  const kind = outcome ? outcomes.indexOf(outcome) + 1 : 0;
  const marks = [strike, kind, swollen, cream, wait, isKeyDown ? 1 : 0];
  return { ...pawn, ride: { gauges: [], marks } };
}

/** How long a strike keeps somebody busy, from the key on. */
export function findStrikeEnd(outcome: Outcome | undefined): number {
  const { falls, lies, lifts } = flySwatter.strike;
  if (outcome === "MISS") return falls + flySwatter.stuck;
  if (outcome === "BLOCKED") return falls + flySwatter.clash.steps;
  return falls + lies + lifts;
}

export function findCake(figureCount: number) {
  return growField(flySwatter.cake, figureCount);
}

/** Moves everybody's swatter, on the server as well as on the pages. */
export class Cake {
  readonly halfWidth: number;
  readonly halfDepth: number;
  details: FlySwatterDetails;
  /**
   * How many steps late a page shows the insects. The server knows that from the
   * inputs, but a page that calculates ahead has to be told.
   */
  delay = 0;

  constructor(details: FlySwatterDetails) {
    const { halfWidth, halfDepth } = findCake(details.figureCount);
    this.halfWidth = halfWidth;
    this.halfDepth = halfDepth;
    this.details = details;
  }

  /** Moves all swatters by one step, and says what those hit that come down. */
  readonly move: MovePawns = (pawns, inputs, step) => {
    const moved = pawns.map((pawn, position) =>
      this.#hover(pawn, inputs[position] ?? idle),
    );
    const { falls } = flySwatter.strike;
    // First of all who is in the way of whom, no matter who comes first.
    const states = moved.map(readSwatter);
    const isBlocked = moved.map((pawn, position) =>
      moved.some((other, index) => {
        if (index === position || findWay(pawn, other) > flySwatter.clash.reach)
          return false;
        const [own, their] = [states[position], states[index]];
        if (!own || !their) return false;
        // Both are on their way down, or the other one was a bit earlier.
        const isMeeting = own.strike === falls && isNear(their.strike);
        const isMet = their.strike === falls && isFalling(own.strike);
        return isMeeting || isMet;
      }),
    );
    return moved
      .map((pawn, position): Pawn => {
        const state = states[position];
        if (!state) return pawn;
        if (isBlocked[position]) {
          return writeSwatter(pawn, {
            ...state,
            strike: falls,
            outcome: "BLOCKED",
          });
        }
        if (state.strike !== falls || state.outcome) return pawn;
        const seen = findSeen(inputs[position], step, this.delay);
        return writeSwatter(pawn, {
          ...state,
          outcome: this.#judge(pawn, seen),
        });
      })
      .map((pawn, position, all) => {
        const state = readSwatter(pawn);
        const isSplashed = all.some(
          (other, index) =>
            index !== position &&
            readSwatter(other).strike === falls &&
            readSwatter(other).outcome === "MISS" &&
            findWay(pawn, other) < flySwatter.splash.reach,
        );
        if (!isSplashed || state.strike > 0) return roundVehicle(pawn);
        const cream = flySwatter.splash.steps;
        return roundVehicle(writeSwatter(pawn, { ...state, cream }));
      });
  };

  /** Whatever sits below a swatter that comes down there. */
  findBelow({ x, z }: Pick<Pawn, "x" | "z">, seen: number): Insect[] {
    return this.details.insects.filter((insect) => {
      if (!isSitting(insect, seen)) return false;
      const place = findInsect(insect, seen) ?? insect;
      const reach = flySwatter.reach + 0.4 * insects[insect.kind].radius;
      return findWay(place, { x, z }) < reach;
    });
  }

  #judge(pawn: Pawn, seen: number): Outcome {
    const below = this.findBelow(pawn, seen);
    if (below.some(({ kind }) => kind === "WASP")) return "STUNG";
    return below.length > 0 ? "HIT" : "MISS";
  }

  #hover(pawn: Pawn, input: Input): Pawn {
    const before = readSwatter(pawn);
    let { strike, outcome, wait, isKeyDown } = before;
    let swollen = Math.max(0, before.swollen - 1);
    const cream = Math.max(0, before.cream - 1);
    wait = Math.max(0, wait - 1);
    // A press must not be lost because it was a bit late.
    for (const { jump, shove } of [...(input.missed ?? []), input]) {
      if ((jump || shove) && !isKeyDown) wait = flySwatter.patience;
      isKeyDown = jump || shove;
    }
    if (strike > 0) {
      strike++;
      if (strike >= findStrikeEnd(outcome)) {
        if (outcome === "STUNG") swollen = flySwatter.sting.steps;
        strike = 0;
        outcome = undefined;
      }
    } else if (wait > 0 && swollen === 0 && cream === 0) {
      strike = 1;
      wait = 0;
    }
    const state = { strike, outcome, swollen, cream, wait, isKeyDown };
    const next = writeSwatter(pawn, state);
    if (strike > 0) return { ...next, velocityX: 0, velocityZ: 0 };
    return this.#keepAbove(glide(next, input, swollen > 0));
  }

  /** Nobody can strike beyond the edge of the cake. */
  #keepAbove(pawn: Pawn): Pawn {
    const [x, z] = [pawn.x / this.halfWidth, pawn.z / this.halfDepth];
    const distance = Math.sqrt(x * x + z * z);
    if (distance <= 1) return pawn;
    const [edgeX, edgeZ] = [pawn.x / distance, pawn.z / distance];
    return {
      ...pawn,
      x: edgeX,
      z: edgeZ,
      velocityX: 0.8 * pawn.velocityX,
      velocityZ: 0.8 * pawn.velocityZ,
    };
  }
}

function isFalling(strike: number): boolean {
  return strike > 0 && strike < flySwatter.strike.falls;
}

/** Whether a swatter is on its way down, or has just arrived there. */
function isNear(strike: number): boolean {
  return strike > 0 && strike <= flySwatter.strike.falls + 3;
}

/** Which step of the insects somebody sees right now. */
function findSeen(input: Input | undefined, step: number, delay = 0): number {
  // However slow a connection is, nobody hits what left long ago.
  return Math.min(step, Math.max(step - 12, input?.seenStep ?? step - delay));
}

function glide(pawn: Pawn, { x, z }: Input, isSwollen: boolean): Pawn {
  const { speed, acceleration, braking } = flySwatter.hover;
  const length = Math.sqrt(x * x + z * z);
  const top = speed * (isSwollen ? flySwatter.sting.speedShare : 1);
  const share = length > 0 ? top / Math.max(1, length) : 0;
  const rate = (length > 0 ? acceleration : braking) / stepsPerSecond;
  const velocityX = approach(pawn.velocityX, x * share, rate);
  const velocityZ = approach(pawn.velocityZ, z * share, rate);
  return {
    ...pawn,
    velocityX,
    velocityZ,
    x: pawn.x + velocityX / stepsPerSecond,
    z: pawn.z + velocityZ / stepsPerSecond,
  };
}

export function findWay(
  one: Pick<Pawn, "x" | "z">,
  other: Pick<Pawn, "x" | "z">,
): number {
  const [x, z] = [other.x - one.x, other.z - one.z];
  return Math.sqrt(x * x + z * z);
}

export interface Stand {
  readonly x: number;
  readonly z: number;
}

/**
 * Where everybody stands, from the left around the back to the right. Nobody
 * stands in front, because nobody could see the cake behind them.
 */
export function findStands(figureCount: number): Stand[] {
  const { halfWidth, halfDepth } = findCake(figureCount);
  return Array.from({ length: figureCount }, (_, position) => {
    const share = figureCount > 1 ? position / (figureCount - 1) : 0.5;
    // In full turns, with 0 to the right and 0.75 at the back.
    const turns = 0.47 + 0.56 * share;
    return {
      x: round((halfWidth + 1.15) * sineOfTurns(turns + 0.25)),
      z: round((halfDepth + 1.15) * sineOfTurns(turns)),
    };
  });
}

/** Everybody begins above the part of the cake in front of them. */
export function createSwatters(figureCount: number): Pawn[] {
  return findStands(figureCount).map(({ x, z }) => {
    const pawn = createPawn(0.62 * x, 0.6 * z);
    const length = Math.sqrt(x * x + z * z);
    return writeSwatter(
      { ...pawn, facingX: round(-x / length), facingZ: round(-z / length) },
      readSwatter(pawn),
    );
  });
}

export function countPoints(
  { kills }: Pick<FlySwatterDetails, "kills">,
  position: number,
  step = Infinity,
): number {
  return kills.reduce((sum, kill) => {
    const isKnown = kill.by === position && kill.step <= step;
    return isKnown ? sum + insects[kill.kind].points : sum;
  }, 0);
}

export function createFlySwatterRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & { cake: Cake } {
  const start = createSwatters(figureCount);
  const cake = new Cake({ figureCount, insects: [], kills: [], holes: [] });
  const guests = new Guests(cake, random);
  let isOver = false;

  return {
    cake,
    get details() {
      return cake.details;
    },
    pawns: start,
    step: (pawns, inputs, step) => {
      const moved = cake.move(pawns, inputs, step);
      if (isOver) return moved;
      const seen = moved.map((_, position) => findSeen(inputs[position], step));
      guests.advance(moved, seen, step);
      isOver = step >= flySwatter.duration;
      return moved;
    },
    get isOver() {
      return isOver;
    },
    rank: () => rankSwatters(cake.details),
  };
}

export function rankSwatters(details: FlySwatterDetails): number[][] {
  const positions = Array.from(
    { length: details.figureCount },
    (_, position) => position,
  );
  const points = positions.map((position) => countPoints(details, position));
  return [...new Set(points)]
    .toSorted((one, other) => other - one)
    .map((value) => positions.filter((position) => points[position] === value));
}

/** Decides who comes and who goes. Only the server has one of these. */
class Guests {
  readonly #cake: Cake;
  readonly #random: Random;
  /** How close each of them is to leaving, by number. */
  readonly #alarms = new Map<number, number>();
  /** When it leaves even if nobody disturbs it. */
  readonly #plans = new Map<number, number>();
  #nextId = 0;
  #nextAt = 1;

  constructor(cake: Cake, random: Random) {
    this.#cake = cake;
    this.#random = random;
  }

  advance(pawns: readonly Pawn[], seen: readonly number[], step: number): void {
    const before = this.#cake.details;
    this.#strikeDown(pawns, seen, step);
    this.#watchShadows(pawns, step);
    this.#invite(pawns, step);
    const { details } = this.#cake;
    const oldest = step - flySwatter.memory;
    const { insects: all } = details;
    const rest = all.filter(
      ({ leavesAt = Infinity, hitAt = Infinity }) =>
        leavesAt + departureSteps > oldest && hitAt > oldest,
    );
    if (rest.length < all.length && details !== before) {
      this.#cake.details = { ...details, insects: rest };
    }
  }

  #strikeDown(
    pawns: readonly Pawn[],
    seen: readonly number[],
    step: number,
  ): void {
    for (const [by, pawn] of pawns.entries()) {
      const { strike, outcome } = readSwatter(pawn);
      if (strike !== flySwatter.strike.falls) continue;
      const { x, z } = pawn;
      if (outcome === "MISS") {
        const { holes } = this.#cake.details;
        const hole = { step, x, z };
        this.#cake.details = {
          ...this.#cake.details,
          holes: [...holes, hole].slice(-24),
        };
      }
      if (outcome === "HIT") {
        const below = this.#cake.findBelow(pawn, seen[by] ?? step);
        const kills = below.map(({ kind, ...insect }) => ({
          by,
          step,
          kind,
          x: insect.x,
          z: insect.z,
        }));
        this.#cake.details = {
          ...this.#cake.details,
          kills: [...this.#cake.details.kills, ...kills],
        };
        this.#change(below, { hitAt: step });
      }
      if (outcome === "STUNG") {
        // It has done its work.
        const below = this.#cake.findBelow(pawn, seen[by] ?? step);
        this.#change(below, { leavesAt: step + 4 });
      }
      for (const insect of this.#cake.details.insects) {
        const isClose = findWay(insect, pawn) < flySwatter.shock.reach;
        if (isClose) this.#frighten(insect, flySwatter.shock.alarm);
      }
    }
  }

  #watchShadows(pawns: readonly Pawn[], step: number): void {
    const { alarm, hover } = flySwatter;
    const leaving: Insect[] = [];
    for (const insect of this.#cake.details.insects) {
      if (!isSitting(insect, step) || insect.leavesAt !== undefined) continue;
      let fright = 0;
      for (const pawn of pawns) {
        if (findWay(insect, pawn) > alarm.reach) continue;
        const { strike } = readSwatter(pawn);
        // What comes down is too fast for anybody.
        if (strike > 0) continue;
        const { velocityX, velocityZ } = pawn;
        const speed = Math.sqrt(velocityX ** 2 + velocityZ ** 2) / hover.speed;
        fright = Math.max(fright, alarm.still + alarm.fast * speed);
      }
      if (isCleaning(insect, step)) fright *= alarm.whileCleaning;
      this.#frighten(insect, fright);
      const isScared = (this.#alarms.get(insect.id) ?? 0) >= 1;
      const isBored = step >= (this.#plans.get(insect.id) ?? Infinity);
      if (isScared || isBored) leaving.push(insect);
    }
    this.#change(leaving, { leavesAt: step });
  }

  #frighten({ id, kind }: Insect, alarm: number): void {
    const before = this.#alarms.get(id) ?? 0;
    // Without any shadow, everybody calms down again.
    const change = alarm > 0 ? alarm * insects[kind].caution : -0.02;
    this.#alarms.set(id, Math.max(0, before + change));
  }

  #change(changed: readonly Insect[], news: Partial<Insect>): void {
    if (changed.length === 0) return;
    const ids = new Set(changed.map(({ id }) => id));
    const { details } = this.#cake;
    this.#cake.details = {
      ...details,
      insects: details.insects.map((insect) =>
        ids.has(insect.id) ? { ...insect, ...news } : insect,
      ),
    };
  }

  #invite(pawns: readonly Pawn[], step: number): void {
    if (step < this.#nextAt) return;
    const { duration, swarmFrom } = flySwatter;
    if (step > duration - approachSteps - 10) return;
    const isSwarm = step > swarmFrom;
    const { details } = this.#cake;
    const guests = details.insects.filter(
      ({ leavesAt, hitAt }) => leavesAt === undefined && hitAt === undefined,
    );
    const { figureCount } = details;
    const usual = Math.round(1.5 * figureCount) + 2;
    const wanted = isSwarm ? 2 * usual + 2 : usual;
    if (guests.length >= wanted) return;
    this.#nextAt = step + (isSwarm ? 3 : drawInteger(this.#random, 5, 12));
    const kind = this.#chooseKind(guests, step);
    const place = this.#choosePlace(kind, guests, pawns);
    if (!place) return;
    const insect: Insect = {
      id: this.#nextId++,
      kind,
      ...place,
      landsAt: step + approachSteps + 1,
      from: round(this.#random()),
    };
    const [least, most] = insects[kind].stay;
    const stay = drawInteger(this.#random, least, most);
    this.#plans.set(insect.id, insect.landsAt + stay);
    this.#cake.details = { ...details, insects: [...details.insects, insect] };
  }

  #chooseKind(guests: readonly Insect[], step: number): InsectKind {
    const { figureCount } = this.#cake.details;
    const count = (kind: InsectKind) =>
      guests.filter((guest) => guest.kind === kind).length;
    // First, everybody gets to know the flies.
    const mostWasps = step < 90 ? 0 : figureCount > 4 ? 3 : 2;
    const chance = this.#random();
    if (count("WASP") < mostWasps && chance < 0.3) return "WASP";
    const mostBluebottles = figureCount > 4 ? 2 : 1;
    if (count("BLUEBOTTLE") < mostBluebottles && chance > 0.82) {
      return "BLUEBOTTLE";
    }
    return "FLY";
  }

  /** Flies like company, and wasps like to sit where somebody will strike. */
  #choosePlace(
    kind: InsectKind,
    guests: readonly Insect[],
    pawns: readonly Pawn[],
  ): { x: number; z: number } | undefined {
    const random = this.#random;
    const { halfWidth, halfDepth } = this.#cake;
    const { holes } = this.#cake.details;
    const flies = guests.filter((guest) => guest.kind === "FLY");
    const likesCompany = random() < (kind === "FLY" ? 0.35 : 0.5);
    const [least, most] = kind === "FLY" ? [0.6, 0.85] : [1.15, 1.5];
    for (let attempt = 0; attempt < 24; attempt++) {
      const turns = random();
      let x: number;
      let z: number;
      if (likesCompany && kind !== "BLUEBOTTLE" && flies.length > 0) {
        const friend = drawFrom(random, flies);
        const distance = least + random() * (most - least);
        x = friend.x + distance * sineOfTurns(turns + 0.25);
        z = friend.z + distance * sineOfTurns(turns);
      } else {
        const reach = Math.sqrt(random());
        x = reach * halfWidth * sineOfTurns(turns + 0.25);
        z = reach * halfDepth * sineOfTurns(turns);
      }
      const edge = (x / halfWidth) ** 2 + (z / halfDepth) ** 2;
      const place = { x: round(x), z: round(z) };
      const isFree =
        edge < 0.85 &&
        guests.every((guest) => findWay(guest, place) > 0.55) &&
        holes.slice(-10).every((hole) => findWay(hole, place) > 0.7) &&
        // Nobody sits down below a swatter.
        pawns.every((pawn) => findWay(pawn, place) > 1.5);
      if (isFree) return place;
    }
    return undefined;
  }
}
