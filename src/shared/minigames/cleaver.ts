// Hackbeil: one or two sit on giant cleavers above a cutting board, everybody
// else runs across it, takes a little flag at the far end and brings it back.
// Every blow is announced, and until it falls, the cleaver still follows them.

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
import { growField } from "./field-size.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";
import { countSmallerTeam } from "./teams.ts";
import { brakeLanding } from "./track.ts";

/** Every number of the rules. Lengths are in meters. */
export const cleaver = {
  seconds: 32,
  /** With four of them. Six get more of everything. */
  halfWidth: 6.2,
  halfDepth: 2.9,
  /** So much at both ends of the board belongs to the runners. */
  safeWidth: 1.5,
  /** How high the cleaver hangs. */
  hangingY: 2.4,
  /**
   * Half of what the blade covers, along the board and across it. Everybody sees
   * exactly this on the wood.
   */
  blade: { halfWidth: 1.15, halfDepth: 1.35 },
  /** So much of a body has to be below it, compared to all of it. */
  share: 0.55,
  /** Compared to somebody who runs. Almost as fast, so one can stay above them. */
  pace: 0.95,
  /** From the first twitch until it hits the wood. */
  announceSteps: 15,
  /** So long, it still follows whoever steers it. Then everybody knows where. */
  followSteps: 9,
  fallSteps: 3,
  /** It stays there for a moment, and then it goes up again. */
  downSteps: 10,
  riseSteps: 20,
  /** Two of them would never let anybody through, so they take longer. */
  slowRiseSteps: 34,
  /** Boards have to be sanded sometimes. The oldest notch disappears first. */
  mostNotches: 9,
  /** Around the blade, everybody trips who has both feet on the wood. */
  tremorReach: 0.9,
  tremorSteps: 9,
  /** Whoever is hit is gone for so many steps, and starts again at the edge. */
  slicedSteps: 36,
} as const;

export const lastStep = cleaver.seconds * stepsPerSecond;
/** With so many flags at home, the runners win. Found with simulated games. */
export const goals: Readonly<Record<number, number>> = {
  4: 11,
  6: 7,
};

/** How large the board is, and where on it everybody is safe. */
export interface BoardPlan {
  readonly halfWidth: number;
  readonly halfDepth: number;
  /** On the left, everybody starts, */
  readonly homeX: number;
  /** and the flags are on the right. */
  readonly flagX: number;
}

export function planBoard(figureCount: number): BoardPlan {
  const { halfWidth, halfDepth } = growField(cleaver, figureCount);
  const flagX = round(halfWidth - cleaver.safeWidth);
  return { halfWidth, halfDepth, homeX: -flagX, flagX };
}

/** What a cleaver is doing, one after the other. */
export type CleaverState =
  "HANGING" | "ANNOUNCED" | "FALLING" | "DOWN" | "RISING";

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
}

/** What pages have to know. Everything else is in the pawns. */
export interface CleaverDetails {
  figureCount: number;
  notches: readonly Notch[];
  /** Only the latest ones. */
  blows: readonly Blow[];
  /** How often anybody was hit so far. */
  hits: number;
  flags: number;
}

const { announceSteps, followSteps, fallSteps, downSteps } = cleaver;
const landsAt = announceSteps + fallSteps;

/** For how many steps a blow has been going on, 0 without any. */
function readAge({ ride }: Pawn): number {
  return ride?.marks[0] ?? 0;
}

export function readState(pawn: Pawn): CleaverState {
  const age = readAge(pawn);
  if (age === 0) return "HANGING";
  if (age <= announceSteps) return "ANNOUNCED";
  if (age <= landsAt) return "FALLING";
  return age <= landsAt + downSteps ? "DOWN" : "RISING";
}

/** From 0 to 1, how much of its announcement is over. */
export function readAnnouncement(pawn: Pawn): number {
  return Math.min(1, readAge(pawn) / announceSteps);
}

function heightAt(age: number, riseSteps: number): number {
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

/** The cutting board, and everything that happens on it and above it. */
export class Board {
  /** The first figures sit on the cleavers, all others run. */
  readonly leaderCount: number;
  readonly goal: number;
  readonly plan: BoardPlan;
  /** So long it takes until a cleaver hangs again. */
  readonly riseSteps: number;
  readonly #board: Arena;
  /** The blade never gets to where everybody has to be safe. */
  readonly #rail: Arena;
  /** Whatever the server says from now on, this is what counts. */
  details: CleaverDetails;

  constructor(figureCount: number) {
    const goal = goals[figureCount];
    if (!goal) throw new RangeError(`${figureCount} do not fit on the board`);
    this.goal = goal;
    this.plan = planBoard(figureCount);
    const { halfWidth, halfDepth, flagX } = this.plan;
    const { blade } = cleaver;
    this.#board = { halfWidth, halfDepth, edge: "WALL" };
    this.#rail = {
      halfWidth: flagX - blade.halfWidth + bodyRadius,
      halfDepth: halfDepth - blade.halfDepth + bodyRadius,
      edge: "WALL",
    };
    this.leaderCount = countSmallerTeam(figureCount);
    const { riseSteps, slowRiseSteps } = cleaver;
    this.riseSteps = this.leaderCount > 1 ? slowRiseSteps : riseSteps;
    this.details = { figureCount, notches: [], blows: [], hits: 0, flags: 0 };
  }

  isLeader(position: number): boolean {
    return position < this.leaderCount;
  }

  /** Moves all pawns by one step. Pages run it, too. */
  readonly move: MovePawns = (pawns, inputs) => {
    const { leaderCount } = this;
    const leaders = this.#moveLeaders(pawns.slice(0, leaderCount), inputs);
    const runners = this.#moveRunners(
      pawns.slice(leaderCount),
      inputs.slice(leaderCount),
      leaders,
    );
    return [...leaders, ...runners];
  };

  #moveLeaders(pawns: readonly Pawn[], inputs: readonly Input[]): Pawn[] {
    const ages = pawns.map((pawn, position) =>
      goOn(pawn, inputs[position] ?? idle, this.riseSteps),
    );
    const wishes = pawns.map((_, position): Input => {
      const { x, z } = inputs[position] ?? idle;
      const age = ages[position] ?? 0;
      // From then on, nobody changes their mind.
      if (age > followSteps) return idle;
      const length = Math.max(1, Math.sqrt(x * x + z * z));
      const share = cleaver.pace / length;
      return { ...idle, x: x * share, z: z * share };
    });
    const grounded = pawns.map((pawn) => ({ ...pawn, y: 0, velocityY: 0 }));
    return movePawns(grounded, wishes, this.#rail).map((moved, position) => {
      const age = ages[position] ?? 0;
      const isHeld = age > followSteps;
      const input = inputs[position] ?? idle;
      const before = pawns[position] as Pawn;
      return {
        ...moved,
        ...(isHeld && { x: before.x, z: before.z, velocityX: 0, velocityZ: 0 }),
        y: round(heightAt(age, this.riseSteps)),
        staggerSteps: 0,
        shoveCoolDownSteps: 0,
        ride: { gauges: [], marks: [age, hasPressed(input) ? 1 : 0] },
      };
    });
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
    const moved = movePawns(pawns, wishes, this.#board);
    return moved.map((pawn, index) => {
      const before = pawns[index] as Pawn;
      const { loot = 0, slicedSteps = 0 } = before;
      if (slicedSteps > 1) {
        return { ...before, slicedSteps: slicedSteps - 1 };
      }
      if (slicedSteps === 1) {
        return createRunner(index, pawns.length, this.plan);
      }
      const landed = brakeLanding(before, pawn);
      const held = { ...landed, ...(loot > 0 && { loot }) };
      const runner = carryFlag(held, this.plan);
      return leaders.reduce(hitBy, runner);
    });
  }
}

function hasPressed({ jump, shove }: Input): boolean {
  return jump || shove;
}

/** One step further in a blow, or the first one of the next blow. */
function goOn(pawn: Pawn, input: Input, riseSteps: number): number {
  const age = readAge(pawn);
  // Every blow needs a new press, so nobody wins by holding a key.
  const wasDown = pawn.ride?.marks[1] === 1;
  if (age === 0) return hasPressed(input) && !wasDown ? 1 : 0;
  return age >= landsAt + downSteps + riseSteps ? 0 : age + 1;
}

/** What a blade does with whoever is below it, or too close. */
function hitBy(runner: Pawn, leader: Pawn): Pawn {
  if (readAge(leader) !== landsAt || isSliced(runner)) return runner;
  const { blade, share, tremorReach, tremorSteps, slicedSteps } = cleaver;
  const beside = Math.abs(runner.x - leader.x) - blade.halfWidth;
  const before = Math.abs(runner.z - leader.z) - blade.halfDepth;
  const isBelow = beside < bodyRadius * share && before < bodyRadius * share;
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
function carryFlag(pawn: Pawn, { homeX, flagX }: BoardPlan): Pawn {
  if (pawn.x > flagX) return { ...pawn, loot: 1 };
  if (pawn.x > homeX) return pawn;
  const { loot, ...rest } = pawn;
  return rest;
}

function createRunner(
  index: number,
  count: number,
  { halfWidth, halfDepth }: BoardPlan,
): Pawn {
  const share = (index + 0.5) / count - 0.5;
  const pawn = createPawn(-halfWidth + 0.75, share * 2 * (halfDepth - 0.1));
  return { ...pawn, facingX: 1, facingZ: 0 };
}

export function createCleaverPawns(figureCount: number): Pawn[] {
  const leaderCount = countSmallerTeam(figureCount);
  const plan = planBoard(figureCount);
  return Array.from({ length: figureCount }, (_, position) => {
    if (position >= leaderCount) {
      const [index, count] = [
        position - leaderCount,
        figureCount - leaderCount,
      ];
      return createRunner(index, count, plan);
    }
    const x = position * 3.4 - 1.2;
    const pawn = createPawn(x, 0);
    return {
      ...pawn,
      y: cleaver.hangingY,
      ride: { gauges: [], marks: [0, 0] },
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
    if (readAge(pawn) !== landsAt) return;
    const { x, z } = pawn;
    const hits = runners.filter(
      (position) =>
        isSliced(moved[position] as Pawn) &&
        !isSliced(before[position] as Pawn),
    );
    const blow: Blow = { step, by: leader, x, z, hits };
    const { details } = table;
    const notches = [...details.notches, { x, z, step }];
    table.details = {
      ...details,
      notches: notches.slice(-cleaver.mostNotches),
      blows: [...details.blows, blow].slice(-4),
      hits: details.hits + hits.length,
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
