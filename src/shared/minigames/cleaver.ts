// Hackbeil: one or two sit on giant cleavers above a cutting board, everybody
// else runs across it, takes a little flag at the far end and brings it back.
// Every blow is announced and leaves a notch. Whoever hits the same notch twice
// is stuck in it, and everybody on the board knows that.

import {
  bodyRadius,
  createPawn,
  idle,
  movePawns,
  round,
  stepsPerSecond,
  type Arena,
  type Input,
  type MovePawns,
  type Pawn,
} from "../movement.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";
import { countSmallerTeam } from "./teams.ts";
import { brakeLanding } from "./track.ts";

/** Every number of the rules. Lengths are in meters. */
export const cleaver = {
  seconds: 34,
  halfWidth: 6.2,
  halfDepth: 2.9,
  /** So much at both ends of the board belongs to the runners. */
  safeWidth: 1.5,
  /** How high the cleaver hangs. */
  hangingY: 2.4,
  /** Half of what the blade covers, along the board and across it. */
  blade: { halfWidth: 0.55, halfDepth: 1.75 },
  /** Compared to somebody who runs, because a cleaver is heavy. */
  pace: 0.86,
  /** From the first twitch until it hits the wood. */
  announceSteps: 16,
  fallSteps: 4,
  /** It stays there for a moment, and then it goes up again. */
  downSteps: 5,
  riseSteps: 7,
  /** In a notch, it takes that long, */
  stuckSteps: 75,
  /** unless somebody rattles: every new direction saves so many steps. */
  rattleSteps: 3,
  /** This close to an old notch, the blade slides into it. */
  notchReach: 0.42,
  notchDepth: 1.1,
  /** Boards have to be sanded sometimes. The oldest notch disappears first. */
  mostNotches: 9,
  /** Around the blade, everybody trips who has both feet on the wood. */
  tremorReach: 1.5,
  tremorSteps: 9,
  /** Whoever is hit is gone for so many steps, and starts again at the edge. */
  slicedSteps: 48,
} as const;

export const lastStep = cleaver.seconds * stepsPerSecond;
/** On the left, everybody starts, and the flags are on the right. */
export const homeX = -(cleaver.halfWidth - cleaver.safeWidth);
export const flagX = cleaver.halfWidth - cleaver.safeWidth;

/** With so many flags at home, the runners win. Found with simulated games. */
export const goals: Readonly<Record<number, number>> = {
  4: 15,
  6: 14,
};

/** What a cleaver is doing, one after the other. */
export type CleaverState =
  "HANGING" | "ANNOUNCED" | "FALLING" | "DOWN" | "STUCK" | "RISING";

export interface Notch {
  readonly x: number;
  readonly z: number;
  readonly step: number;
}

/** A blow that has just hit the wood, and whom. */
export interface Blow {
  readonly step: number;
  readonly by: number;
  readonly x: number;
  readonly z: number;
  readonly hits: readonly number[];
  readonly isStuck: boolean;
}

/** What pages have to know. Everything else is in the pawns. */
export interface CleaverDetails {
  figureCount: number;
  notches: readonly Notch[];
  /** Only the latest ones. */
  blows: readonly Blow[];
  flags: number;
}

const { announceSteps, fallSteps, downSteps, riseSteps } = cleaver;
const landsAt = announceSteps + fallSteps;

/**
 * For how many steps a blow has been going on, 0 without any, for how many more
 * it is stuck, and the direction in which it was pulled last.
 */
interface Swing {
  readonly age: number;
  readonly stuck: number;
  readonly pull: number;
}

function readSwing({ ride }: Pawn): Swing {
  const [age = 0, stuck = 0, pull = 0] = ride?.marks ?? [];
  return { age, stuck, pull };
}

export function readState(pawn: Pawn): CleaverState {
  const { age, stuck } = readSwing(pawn);
  if (age === 0) return "HANGING";
  if (stuck > 0) return "STUCK";
  if (age <= announceSteps) return "ANNOUNCED";
  if (age <= landsAt) return "FALLING";
  return age <= landsAt + downSteps ? "DOWN" : "RISING";
}

/** From 0 to 1, how much of its announcement is over. */
export function readAnnouncement(pawn: Pawn): number {
  return Math.min(1, readSwing(pawn).age / announceSteps);
}

/** For how long it is still stuck, from 1 to 0. */
export function readStuck(pawn: Pawn): number {
  return readSwing(pawn).stuck / cleaver.stuckSteps;
}

function heightAt(age: number): number {
  const { hangingY } = cleaver;
  // It goes up a bit before it comes down, like every blow.
  if (age <= announceSteps) return hangingY + (0.7 * age) / announceSteps;
  if (age <= landsAt) {
    const share = (age - announceSteps) / fallSteps;
    return (hangingY + 0.7) * (1 - share * share);
  }
  const risen = Math.max(0, age - landsAt - downSteps);
  return hangingY * Math.min(1, risen / riseSteps);
}

const board: Arena = {
  halfWidth: cleaver.halfWidth,
  halfDepth: cleaver.halfDepth,
  edge: "WALL",
};
/** The blade never gets to where everybody has to be safe. */
const rail: Arena = {
  halfWidth: flagX - cleaver.blade.halfWidth + bodyRadius,
  halfDepth: cleaver.halfDepth - cleaver.blade.halfDepth + bodyRadius,
  edge: "WALL",
};

/** The cutting board, and everything that happens on it and above it. */
export class Board {
  /** The first figures sit on the cleavers, all others run. */
  readonly leaderCount: number;
  readonly goal: number;
  /** Whatever the server says from now on, this is what counts. */
  details: CleaverDetails;

  constructor(figureCount: number) {
    const goal = goals[figureCount];
    if (!goal) throw new RangeError(`${figureCount} do not fit on the board`);
    this.goal = goal;
    this.leaderCount = countSmallerTeam(figureCount);
    this.details = { figureCount, notches: [], blows: [], flags: 0 };
  }

  isLeader(position: number): boolean {
    return position < this.leaderCount;
  }

  /** Into which notch a blow at this place slides that lands in this step. */
  findNotch(
    { x, z }: Pick<Pawn, "x" | "z">,
    landing = Infinity,
  ): Notch | undefined {
    const { notchReach, notchDepth } = cleaver;
    return this.details.notches.find(
      (notch) =>
        notch.step < landing &&
        Math.abs(notch.x - x) < notchReach &&
        Math.abs(notch.z - z) < notchDepth,
    );
  }

  /** Moves all pawns by one step. Pages run it, too. */
  readonly move: MovePawns = (pawns, inputs, step) => {
    const { leaderCount } = this;
    const leaders = this.#moveLeaders(
      pawns.slice(0, leaderCount),
      inputs,
      step,
    );
    const runners = this.#moveRunners(
      pawns.slice(leaderCount),
      inputs.slice(leaderCount),
      leaders,
    );
    return [...leaders, ...runners];
  };

  #moveLeaders(
    pawns: readonly Pawn[],
    inputs: readonly Input[],
    step: number,
  ): Pawn[] {
    const swings = pawns.map((pawn, position) =>
      this.#swing(pawn, inputs[position] ?? idle, step),
    );
    const wishes = pawns.map((_, position): Input => {
      const { x, z } = inputs[position] ?? idle;
      // Once it is announced, nobody changes their mind.
      if ((swings[position]?.age ?? 0) > 0) return idle;
      const length = Math.max(1, Math.sqrt(x * x + z * z));
      const share = cleaver.pace / length;
      return { ...idle, x: x * share, z: z * share };
    });
    const grounded = pawns.map((pawn) => ({ ...pawn, y: 0, velocityY: 0 }));
    return movePawns(grounded, wishes, rail).map((moved, position) => {
      const { age, stuck, pull } = swings[position] as Swing;
      const isHeld = age > 0;
      const before = pawns[position] as Pawn;
      return {
        ...moved,
        ...(isHeld && { x: before.x, z: before.z, velocityX: 0, velocityZ: 0 }),
        y: round(heightAt(age)),
        staggerSteps: 0,
        shoveCoolDownSteps: 0,
        ride: { gauges: [], marks: [age, stuck, pull] },
      };
    });
  }

  #swing(pawn: Pawn, { x, jump, shove }: Input, step: number): Swing {
    const { age, stuck, pull } = readSwing(pawn);
    if (age === 0) return { age: jump || shove ? 1 : 0, stuck: 0, pull: 0 };
    if (age === landsAt && stuck === 0 && this.findNotch(pawn, step - 1)) {
      return { age, stuck: cleaver.stuckSteps, pull: 0 };
    }
    if (age === landsAt && stuck > 0) {
      const next = Math.sign(x);
      const isRattling = next !== 0 && next !== pull;
      const left = stuck - 1 - (isRattling ? cleaver.rattleSteps : 0);
      // Whatever is free goes on as if nothing had happened.
      if (left <= 0) return { age: age + 1, stuck: 0, pull: 0 };
      return { age, stuck: left, pull: next === 0 ? pull : next };
    }
    const isUp = age >= landsAt + downSteps + riseSteps;
    return { age: isUp ? 0 : age + 1, stuck: 0, pull: 0 };
  }

  #moveRunners(
    pawns: readonly Pawn[],
    inputs: readonly Input[],
    leaders: readonly Pawn[],
  ): Pawn[] {
    const wishes = pawns.map((pawn, index) =>
      // Everybody is shown at the same moment here, so nobody saw the past.
      isSliced(pawn)
        ? idle
        : { ...(inputs[index] ?? idle), seenPawns: undefined },
    );
    const moved = movePawns(pawns, wishes, board);
    return moved.map((pawn, index) => {
      const before = pawns[index] as Pawn;
      const { loot = 0, slicedSteps = 0 } = before;
      if (slicedSteps > 1) {
        return { ...before, slicedSteps: slicedSteps - 1 };
      }
      if (slicedSteps === 1) return createRunner(index, pawns.length);
      const landed = brakeLanding(before, pawn);
      const runner = carryFlag({ ...landed, ...(loot > 0 && { loot }) });
      return leaders.reduce(hitBy, runner);
    });
  }
}

/** What a blade does with whoever is below it, or too close. */
function hitBy(runner: Pawn, leader: Pawn): Pawn {
  const { age, stuck } = readSwing(leader);
  const hasLanded = age === landsAt && stuck === 0;
  if (!hasLanded || isSliced(runner)) return runner;
  const { blade, tremorReach, tremorSteps, slicedSteps } = cleaver;
  const beside = Math.abs(runner.x - leader.x) - blade.halfWidth;
  const before = Math.abs(runner.z - leader.z) - blade.halfDepth;
  const isBelow = beside < bodyRadius * 0.6 && before < bodyRadius * 0.6;
  // It comes from above, so jumping does not help.
  if (isBelow) {
    const { loot, ...rest } = runner;
    return { ...rest, velocityX: 0, velocityZ: 0, slicedSteps };
  }
  const isClose = beside < tremorReach && before < tremorReach * 0.6;
  if (!isClose || runner.y > 0) return runner;
  const away = runner.x < leader.x ? -1 : 1;
  return {
    ...runner,
    velocityX: round(runner.velocityX * 0.4 + away * 2),
    staggerSteps: Math.max(runner.staggerSteps, tremorSteps),
  };
}

export function isSliced({ slicedSteps = 0 }: Pawn): boolean {
  return slicedSteps > 0;
}

/** Into the hands at the far end, and out of them at home. */
function carryFlag(pawn: Pawn): Pawn {
  if (pawn.x > flagX) return { ...pawn, loot: 1 };
  if (pawn.x > homeX) return pawn;
  const { loot, ...rest } = pawn;
  return rest;
}

function createRunner(index: number, count: number): Pawn {
  const { halfWidth, halfDepth } = cleaver;
  const share = (index + 0.5) / count - 0.5;
  const pawn = createPawn(-halfWidth + 0.75, share * 2 * (halfDepth - 0.1));
  return { ...pawn, facingX: 1, facingZ: 0 };
}

export function createCleaverPawns(figureCount: number): Pawn[] {
  const leaderCount = countSmallerTeam(figureCount);
  return Array.from({ length: figureCount }, (_, position) => {
    if (position >= leaderCount) {
      return createRunner(position - leaderCount, figureCount - leaderCount);
    }
    const x = position * 3.4 - 1.2;
    const pawn = createPawn(x, 0);
    return {
      ...pawn,
      y: cleaver.hangingY,
      ride: { gauges: [], marks: [0, 0, 0] },
    };
  });
}

export function createCleaverRules({
  figureCount,
}: Pick<MinigameStart, "figureCount">): MinigameRules & { board: Board } {
  const table = new Board(figureCount);
  const { leaderCount } = table;
  const everybody = Array.from({ length: figureCount }, (_, index) => index);
  const leaders = everybody.slice(0, leaderCount);
  const runners = everybody.slice(leaderCount);
  let isTimeUp = false;
  const hasEnough = () => table.details.flags >= table.goal;

  function noticeBlow(
    leader: number,
    before: readonly Pawn[],
    moved: readonly Pawn[],
    step: number,
  ): void {
    const pawn = moved[leader] as Pawn;
    const { age, stuck } = readSwing(pawn);
    const hasLanded =
      age === landsAt && readSwing(before[leader] as Pawn).age < age;
    if (!hasLanded || stuck > 0) return;
    const { x, z } = pawn;
    const hits = runners.filter(
      (position) =>
        isSliced(moved[position] as Pawn) &&
        !isSliced(before[position] as Pawn),
    );
    const known = table.findNotch(pawn);
    const blow: Blow = { step, by: leader, x, z, hits, isStuck: !!known };
    const { details } = table;
    // The old notch only gets deeper.
    const notches = known
      ? details.notches
      : [...details.notches, { x, z, step }].slice(-cleaver.mostNotches);
    table.details = {
      ...details,
      notches,
      blows: [...details.blows, blow].slice(-4),
    };
  }

  return {
    board: table,
    pawns: createCleaverPawns(figureCount),
    get details(): CleaverDetails {
      return table.details;
    },
    get isOver() {
      return isTimeUp || hasEnough();
    },
    step(pawns, inputs, step) {
      const moved = table.move(pawns, inputs, step);
      if (isTimeUp || hasEnough()) return moved;
      for (const leader of leaders) noticeBlow(leader, pawns, moved, step);
      const arrived = runners.filter(
        (position) =>
          pawns[position]?.loot &&
          !moved[position]?.loot &&
          !isSliced(moved[position] as Pawn),
      );
      if (arrived.length > 0) {
        const { details } = table;
        table.details = { ...details, flags: details.flags + arrived.length };
      }
      isTimeUp = step >= lastStep;
      return moved;
    },
    rank: () => (hasEnough() ? [runners, leaders] : [leaders, runners]),
  };
}
