// Maulwurf: everybody drags a stolen safe through a tunnel, and one of them, or two
// with six figures, wants it to fall. The floor is rotten on one side after the
// other, and only the safe is heavy enough to break it. Everybody pulls it to the
// left or to the right, and all of them see who pulls where.
//
// In front of every gate, half of them see which side is rotten. Nobody knows who
// that is, and a mole may well be among them. So whoever pulls the safe onto rotten
// planks may be lying, or may just have followed the wrong one.
//
// If the safe arrives, the crew has won. So a mole that never does anything wrong
// gives itself away to nobody, but does not win either. If it crashed too often, it
// is gone. Then everybody points at somebody, for all to see, and the crew still
// wins if most of them point at a mole.
//
// A mole sees no more cracks than anybody else, so its page looks like all others.

import { createPawn, round, stepsPerSecond } from "../movement.ts";
import type { Input, MovePawns, Pawn } from "../movement.ts";
import { drawFrom, type Random } from "../random.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";
import { countSmallerTeam } from "./teams.ts";
import { approach } from "../vehicle.ts";

/** Every number of the rules. Lengths are in meters, times in steps. */
export const mole = {
  /** How many times the floor is rotten on one side. */
  gateCount: 8,
  /**
   * So many of them come first and do not count. Everybody sees where they are
   * rotten, to learn what breaks them, and when.
   */
  practiceCount: 1,
  /** Enough to read who you are, and then where to pull, before the first one. */
  firstGateSteps: 5.6 * stepsPerSecond,
  /** Time to see who pulls where, to make up your mind, and to get across. */
  gateSteps: 4.2 * stepsPerSecond,
  /**
   * So long, the safe stands on the planks. Only that breaks them, and everybody
   * can watch it happen. Nobody can pull it away from there anymore.
   */
  haltSteps: 1.3 * stepsPerSecond,
  /** So often, the planks break before the safe is gone. */
  mostCrashes: 3,
  /**
   * How likely the other side is rotten next, by the number of figures. More than
   * half, because the safe is heavy, and only crossing the floor needs everybody.
   * Found with simulated rounds: two moles need less help than one.
   */
  change: { 4: 0.75, 6: 0.6 } as Readonly<Record<number, number>>,
  /** The safe slides so far to each side. */
  reach: 1.1,
  /** Closer to the middle than this, one half of it still is on the bad side. */
  margin: 0.22,
  /**
   * How fast the safe gets if nobody pulls against it, be it by one or by all of
   * them. So whoever pulls alone gets from one side to the other in less than two
   * seconds, and so do three against one.
   */
  speed: 1.9,
  acceleration: 14,
  /** Whoever pulled for less than this part of the time did not take a side. */
  leastPull: 0.15,
  /** After the last crash, before everybody points at somebody. */
  shockSteps: 1.4 * stepsPerSecond,
  accusingSteps: 7 * stepsPerSecond,
  /** Nobody can change anything anymore, and nobody knows yet. */
  suspenseSteps: 2 * stepsPerSecond,
  /** To see who it was. */
  finaleSteps: 4.2 * stepsPerSecond,
  /**
   * All of them walk next to each other, half of them on each side of the safe,
   * so that nobody hides behind somebody else.
   */
  carrierX: 1.45,
  carrierGap: 1.18,
} as const;

/** Left, right, or neither of them, as x points. */
export type Side = -1 | 0 | 1;

/** What everybody knows about a gate once the safe has passed it. */
export interface PassedGate {
  readonly step: number;
  readonly rotten: Side;
  readonly isCrash: boolean;
  /** Where everybody pulled most of the time, by position. */
  readonly pulls: readonly Side[];
}

export interface Verdict {
  readonly step: number;
  readonly moles: readonly number[];
  /** Whom everybody pointed at, or -1. Empty if the safe has arrived. */
  readonly accused: readonly number[];
  readonly hasCrewWon: boolean;
}

export interface MoleDetails {
  readonly figureCount: number;
  /** Where the first gate is rotten. Everybody may know, it does not count. */
  readonly practiceSide?: Side;
  readonly gates: readonly PassedGate[];
  /** From this step on, everybody points at somebody. Only if the safe is gone. */
  readonly accusingAt?: number;
  readonly verdict?: Verdict;
}

export interface MolePrivateDetails {
  readonly isMole: boolean;
  /** The other mole, for whoever is one. Two only know each other. */
  readonly partners: readonly number[];
  /** Which side of a gate is rotten, as far as this player sees it, or 0. */
  readonly crack: { readonly gate: number; readonly side: Side };
  /**
   * A mole has dug this tunnel, so it knows every rotten side. Its page only tells
   * while the own note is open, and nobody else gets this at all.
   */
  readonly insight?: Side;
}

/** In which step the safe is on the planks of a gate. */
export function findGateStep(gate: number): number {
  return Math.round(mole.firstGateSteps + gate * mole.gateSteps);
}

/** The last planks have to be behind them before anybody cheers. */
export function findArrivalStep(): number {
  return findGateStep(mole.gateCount - 1) + mole.haltSteps;
}

/** The gate that comes next. After the last one, `gateCount`. */
export function findNextGate(step: number): number {
  const passed = Math.floor((step - mole.firstGateSteps) / mole.gateSteps) + 1;
  return Math.min(mole.gateCount, Math.max(0, passed));
}

/**
 * Where somebody walks, seen from the middle of the safe. From left to right, like
 * the cards.
 */
export function findPlace(position: number, figureCount: number): number {
  const half = figureCount / 2;
  const { carrierX, carrierGap } = mole;
  return position < half
    ? -carrierX - (half - 1 - position) * carrierGap
    : carrierX + (position - half) * carrierGap;
}

export function readSafe(pawns: readonly Pawn[]): { x: number; speed: number } {
  const [first] = pawns;
  if (!first) return { x: 0, speed: 0 };
  const x = round(first.x - findPlace(0, pawns.length));
  return { x, speed: first.velocityX };
}

/** Where somebody pulls, for everybody to see. */
export function readPull({ ride }: Pawn): Side {
  return toSide(ride?.marks[0] ?? 0);
}

/** Whom somebody points at, or -1. */
export function readAccused({ ride }: Pawn): number {
  return ride?.marks[1] ?? -1;
}

export function createMolePawns(figureCount: number): Pawn[] {
  return Array.from({ length: figureCount }, (_, position) =>
    mark(createPawn(findPlace(position, figureCount), 0), 0, -1),
  );
}

/** Pages run the same function. All it has to know is when the accusing begins. */
export function createMoleMove(
  readDetails: () => Pick<MoleDetails, "accusingAt" | "verdict">,
): MovePawns {
  return (pawns, inputs, step) => {
    const { accusingAt, verdict } = readDetails();
    if (verdict && step >= verdict.step) return [...pawns];
    const keys = pawns.map((_, position) => toSide(inputs[position]?.x ?? 0));
    if (accusingAt === undefined) return carry(pawns, keys, isHalting(step));
    // There is nothing left to pull at.
    if (step < accusingAt) return carry(pawns, [], true);
    if (step >= accusingAt + mole.accusingSteps) return [...pawns];
    return pawns.map((pawn, position) =>
      point(pawn, position, keys[position] ?? 0, pawns.length),
    );
  };
}

/** How long everybody has walked, without the time in which the safe stood. */
export function countWalkedSteps(step: number): number {
  const passed = Math.max(0, findNextGate(step));
  const isLastOver = !isHalting(step) || passed === 0;
  const halts = isLastOver ? passed : passed - 1;
  const standing = isLastOver ? 0 : step - findGateStep(passed - 1);
  return step - halts * mole.haltSteps - standing;
}

/** Whether the safe stands on the planks of a gate, and is too heavy to move. */
export function isHalting(step: number): boolean {
  const gate = findNextGate(step) - 1;
  return gate >= 0 && step < findGateStep(gate) + mole.haltSteps;
}

function carry(
  pawns: readonly Pawn[],
  pulls: readonly Side[],
  isStuck: boolean,
): Pawn[] {
  const safe = readSafe(pawns);
  const goal = isStuck ? 0 : findSpeed(pulls);
  const change = mole.acceleration / stepsPerSecond;
  const speed = isStuck ? 0 : approach(safe.speed, goal, change);
  const wanted = safe.x + speed / stepsPerSecond;
  const x = Math.min(mole.reach, Math.max(-mole.reach, wanted));
  const velocityX = round(x === wanted ? speed : 0);
  return pawns.map((pawn, position) => {
    const place = findPlace(position, pawns.length);
    const moved = { ...pawn, x: round(x + place), velocityX };
    return mark(moved, pulls[position] ?? 0, -1);
  });
}

/**
 * How fast the safe gets with these pulls. Whoever just walks along does not slow
 * down anybody, only pulls against each other do.
 */
export function findSpeed(pulls: readonly Side[]): number {
  const sum = pulls.reduce<number>((total, pull) => total + pull, 0);
  const count = pulls.filter((pull) => pull !== 0).length;
  return (sum / Math.max(1, count)) * mole.speed;
}

/** Every press goes on to the next one, in the order of the cards. */
function point(
  pawn: Pawn,
  position: number,
  key: Side,
  figureCount: number,
): Pawn {
  let accused = readAccused(pawn);
  if (key !== 0 && key !== readPull(pawn)) {
    // Nobody can point at themselves, but it is where everybody begins.
    const from = accused < 0 ? position : accused;
    const next = (at: number) => (at + key + figureCount) % figureCount;
    accused = next(from) === position ? next(next(from)) : next(from);
  }
  return mark({ ...pawn, velocityX: 0 }, key, accused);
}

function mark(pawn: Pawn, pull: Side, accused: number): Pawn {
  return { ...pawn, ride: { gauges: [], marks: [pull, accused] } };
}

function toSide(value: number): Side {
  return value === 0 ? 0 : value < 0 ? -1 : 1;
}

/** Whether the planks hold if the safe is here. */
export function isOnRotten(x: number, rotten: Side): boolean {
  return x * rotten > -mole.margin;
}

export interface MoleRules extends MinigameRules {
  readonly details: MoleDetails;
  privateDetailsFor(position: number): MolePrivateDetails;
}

/** What happens in a round, for examples in which that has to be known before. */
export interface MoleExample {
  readonly moles: readonly number[];
  readonly gates: readonly Gate[];
  /** So many are enough, because nobody wants to watch for longer. */
  readonly mostCrashes: number;
}

export function createMoleRules(
  { figureCount, random }: MinigameStart,
  example?: MoleExample,
): MoleRules {
  const everybody = Array.from({ length: figureCount }, (_, index) => index);
  const moles =
    example?.moles ??
    // The game draws them itself, and not by the order of the pawns, because that
    // is known to everybody.
    drawSome(random, figureCount, countSmallerTeam(figureCount)).toSorted(
      (one, other) => one - other,
    );
  const plan = example?.gates ?? planGates(figureCount, random);
  const mostCrashes = example?.mostCrashes ?? mole.mostCrashes;
  const pawns = createMolePawns(figureCount);
  let gates: readonly PassedGate[] = [];
  let accusingAt: number | undefined;
  /** When everybody finds out who it was. */
  let revealsAt = Infinity;
  let verdict: Verdict | undefined;
  let isOver = false;
  /** How long everybody pulled to the right, and less than 0 for the left. */
  let efforts = everybody.map(() => 0);
  let next = 0;

  const move = createMoleMove(() => ({ accusingAt, verdict }));

  function pass(x: number, step: number): void {
    const rotten = plan[next]?.rotten ?? 0;
    const least = mole.leastPull * (mole.gateSteps - mole.haltSteps);
    const pulls = efforts.map((effort) =>
      Math.abs(effort) < least ? 0 : toSide(effort),
    );
    const isCrash = isOnRotten(x, rotten);
    gates = [...gates, { step, rotten, isCrash, pulls }];
    efforts = everybody.map(() => 0);
    next++;
    if (countCrashes(gates) >= mostCrashes) {
      accusingAt = step + mole.shockSteps;
      revealsAt = accusingAt + mole.accusingSteps + mole.suspenseSteps;
    } else if (next >= mole.gateCount) {
      revealsAt = findArrivalStep() + mole.suspenseSteps;
    }
  }

  return {
    pawns,
    get details() {
      return {
        figureCount,
        ...(!example && { practiceSide: plan[0]?.rotten ?? 1 }),
        gates,
        ...(accusingAt !== undefined && { accusingAt }),
        ...(verdict && { verdict }),
      };
    },
    privateDetailsFor(position) {
      const isMole = moles.includes(position);
      const gate = Math.min(next, mole.gateCount - 1);
      const { rotten = 0, cracks = [] } = plan[gate] ?? {};
      return {
        isMole,
        partners: isMole ? moles.filter((one) => one !== position) : [],
        crack: { gate, side: cracks[position] ?? 0 },
        ...(isMole && { insight: rotten }),
      };
    },
    step(before, inputs: readonly Input[], step) {
      const after = move(before, inputs, step);
      if (verdict) {
        if (step >= verdict.step + mole.finaleSteps) isOver = true;
        return after;
      }
      if (step >= revealsAt) {
        const accused = accusingAt === undefined ? [] : after.map(readAccused);
        const hasCrewWon =
          accusingAt === undefined ||
          countHits(accused, moles) >= countNeededFingers(figureCount);
        verdict = { step, moles, accused, hasCrewWon };
        return after;
      }
      if (accusingAt !== undefined || next >= mole.gateCount) return after;
      // Nothing moves while the safe stands still, so nobody is to blame for it.
      efforts = efforts.map((effort, position) => {
        const pawn = after[position];
        return effort + (pawn && !isHalting(step) ? readPull(pawn) : 0);
      });
      if (step === findGateStep(next)) pass(readSafe(after).x, step);
      return after;
    },
    get isOver() {
      return isOver;
    },
    rank() {
      const crew = everybody.filter((position) => !moles.includes(position));
      return verdict?.hasCrewWon ? [crew, moles] : [moles, crew];
    },
  };
}

/** @param gates All of them from the beginning, because the first is practice. */
export function countCrashes(gates: readonly PassedGate[]): number {
  return gates.slice(mole.practiceCount).filter(({ isCrash }) => isCrash)
    .length;
}

/**
 * More than half of the crew. With fewer, it would be enough if everybody pointed
 * at whoever is next to them.
 */
export function countNeededFingers(figureCount: number): number {
  const crewSize = figureCount - countSmallerTeam(figureCount);
  return Math.floor(crewSize / 2) + 1;
}

/**
 * How many of the crew point at a mole. Whom the moles point at is only for show,
 * and nobody finds out before the end.
 */
export function countHits(
  accused: readonly number[],
  moles: readonly number[],
): number {
  return accused.filter(
    (target, position) => !moles.includes(position) && moles.includes(target),
  ).length;
}

/**
 * So many see where the floor is rotten, once it counts. With two of them, nobody
 * has to watch most of the time, and if they pull against each other, one of them
 * is lying.
 */
export function countViewers(figureCount: number): number {
  return figureCount / 2 - 1;
}

/** Some of all positions, each of them as likely as any other. */
function drawSome(
  random: Random,
  figureCount: number,
  count: number,
): readonly number[] {
  const all = Array.from({ length: figureCount }, (_, position) => position);
  const drawn: number[] = [];
  while (drawn.length < count) {
    const others = all.filter((position) => !drawn.includes(position));
    drawn.push(drawFrom(random, others));
  }
  return drawn;
}

export interface Gate {
  readonly rotten: Side;
  /** Where everybody sees a crack, by position. */
  readonly cracks: readonly Side[];
}

function planGates(figureCount: number, random: Random): readonly Gate[] {
  const { [figureCount]: change = 0.7 } = mole.change;
  let rotten: Side = random() < 0.5 ? -1 : 1;
  return Array.from({ length: mole.gateCount }, (_, gate) => {
    if (gate > 0 && random() < change) rotten = rotten === 1 ? -1 : 1;
    const isPractice = gate < mole.practiceCount;
    const viewers = drawSome(random, figureCount, countViewers(figureCount));
    const cracks = Array.from({ length: figureCount }, (_, position): Side =>
      isPractice || viewers.includes(position) ? rotten : 0,
    );
    return { rotten, cracks };
  });
}
