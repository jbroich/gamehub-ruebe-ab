// Pfandjagd: a yard full of empty bottles, and machines at its sides that take
// them back. Whoever carries many gets slow, and whoever is shoved drops some of
// them. Every bottle is worth the same, and whoever has returned the most wins.

import {
  createPawn,
  idle,
  movePawns,
  round,
  stepsPerSecond,
  wayFrom,
  type Arena,
  type Input,
  type MovePawns,
  type Obstacle,
  type Pawn,
} from "../movement.ts";
import { findDistance, middle, type Place } from "./circle.ts";
import { growField } from "./field-size.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";

/** Every number of the rules. Lengths are in meters. */
export const bottleHunt = {
  lastStep: 40 * stepsPerSecond,
  /** So close, somebody picks up a bottle without doing anything. */
  pickUpDistance: 1,
  /** Every bottle takes away so much of somebody's pace, */
  weight: 0.055,
  /** but nobody gets slower than this. */
  slowest: 0.45,
  /** More than this, nobody can balance. */
  largestLoad: 10,
  /** How many bottles lie around for every figure, as long as nobody hoards. */
  bottlesPerFigure: 3.2,
  /** So much of a carried bottle counts as if it lay around. */
  hoardShare: 0.35,
  /** Somebody up there throws another one so often. */
  supplySteps: 9,
  /** How long a bottle is in the air, from a balcony or from a shoved figure. */
  fallSteps: 26,
  spillSteps: 15,
  /** How far they roll, always a bit away from the machines. */
  shortestSpill: 0.8,
  longestSpill: 2,
  /** So much of a tower falls down after a shove, but at least so many. */
  spillShare: 0.25,
  fewestSpilled: 2,
  /** The machine takes one bottle, and then thinks about it for so long. */
  feedSteps: 6,
  /** Before the first one of a customer, it thinks a bit longer. */
  greetSteps: 10,
  /** Whoever wants something from a machine has to be so close to its front. */
  counterRadius: 1.25,
} as const;

/** From the middle of a machine to where its customers stand. */
const counterDistance = 1.65;
/** They stand at an angle, so that everybody sees their front. */
const [facingAcross, facingAhead] = [0.766, 0.643];

export interface Machine extends Place {
  /** Several small ones, because it does not stand in line with the walls. */
  readonly obstacles: readonly Obstacle[];
  /** Where its front looks to, with a length of 1. */
  readonly facingX: number;
  readonly facingZ: number;
  /** The middle of the place in front of it. */
  readonly counter: Place;
}

export function findYard(figureCount: number) {
  return growField({ halfWidth: 6, halfDepth: 4.9 }, figureCount);
}

/**
 * One in the corner at each side, where nobody can get lost behind it, and with
 * five or six figures another one between them.
 */
export function findMachines(figureCount: number): Machine[] {
  const { halfWidth, halfDepth } = findYard(figureCount);
  const sides = [-1, 1].map((side) =>
    createMachine(
      { x: side * (halfWidth - 0.95), z: 1.1 - halfDepth },
      { x: -side * facingAcross, z: facingAhead },
    ),
  );
  if (figureCount < 5) return sides;
  const back = createMachine({ x: 0, z: 0.8 - halfDepth }, { x: 0, z: 1 });
  return [...sides, back];
}

function createMachine({ x, z }: Place, facing: Place): Machine {
  return {
    x: round(x),
    z: round(z),
    obstacles: [-0.55, 0, 0.55].map((aside) => ({
      x: round(x + facing.z * aside),
      z: round(z - facing.x * aside),
      halfWidth: 0.5,
      halfDepth: facing.x === 0 ? 0.65 : 0.5,
      // Nobody jumps on top of it.
      height: 9,
    })),
    facingX: facing.x,
    facingZ: facing.z,
    counter: {
      x: round(x + facing.x * counterDistance),
      z: round(z + facing.z * counterDistance),
    },
  };
}

export interface Bottle {
  readonly id: number;
  readonly x: number;
  readonly z: number;
  /** In this step it has come to rest, and may be picked up. */
  readonly step: number;
  /** Where it came from. Without it, somebody threw it from a balcony. */
  readonly from?: { readonly x: number; readonly z: number };
}

export interface MachineState {
  /** Whom it serves at the moment. */
  readonly customer?: number;
  /** How many bottles it has already taken from them. */
  readonly count: number;
  /** When it took the last bottle. Later than now for a new customer. */
  readonly tookAt: number;
  /** The last customer who got their money. */
  readonly paid?: {
    readonly position: number;
    readonly count: number;
    readonly step: number;
  };
}

/** What pages have to know. How many bottles somebody has is in the pawns. */
export interface BottleHuntDetails {
  readonly figureCount: number;
  readonly bottles: readonly Bottle[];
  /** By the position of the pawns, in bottles that were paid for. */
  readonly points: readonly number[];
  /** From left to right, then the one at the back. */
  readonly machines: readonly MachineState[];
  readonly isOver?: true;
}

export function findLoad(pawn: Pawn): number {
  return pawn.load ?? 0;
}

/** Compared to somebody without any bottles. */
export function findPace(load: number): number {
  return Math.max(bottleHunt.slowest, 1 - bottleHunt.weight * load);
}

export function isAtCounter(place: Place, { counter }: Machine): boolean {
  return findDistance(place, counter) <= bottleHunt.counterRadius;
}

function countSpilled(load: number): number {
  const { spillShare, fewestSpilled } = bottleHunt;
  return Math.min(load, Math.max(fewestSpilled, Math.ceil(load * spillShare)));
}

/** Walks through the alley, as slowly as the bottles allow. */
export function createAlleyMove(figureCount: number): MovePawns {
  const arena: Arena = {
    ...findYard(figureCount),
    edge: "WALL",
    obstacles: findMachines(figureCount).flatMap(({ obstacles }) => obstacles),
  };
  return (pawns, inputs) => {
    const wishes = pawns.map((pawn, position) =>
      slowDown(inputs[position] ?? idle, findLoad(pawn)),
    );
    return movePawns(pawns, wishes, arena).map((pawn, position) =>
      withLoad(pawn, findLoad(pawns[position] as Pawn)),
    );
  };
}

function slowDown(input: Input, load: number): Input {
  if (load === 0) return input;
  // Diagonally, both keys together are longer than one.
  const length = Math.sqrt(input.x * input.x + input.z * input.z);
  const pace = findPace(load) / Math.max(1, length);
  return { ...input, x: input.x * pace, z: input.z * pace };
}

function withLoad(pawn: Pawn, load: number): Pawn {
  const { load: _, ...others } = pawn;
  return load > 0 ? { ...others, load } : others;
}

/** In a row in front, as far away from each other as possible. */
export function createBottleHuntPawns(figureCount: number): Pawn[] {
  const { halfWidth, halfDepth } = findYard(figureCount);
  return Array.from({ length: figureCount }, (_, position) => {
    const x = ((position + 0.5) / figureCount - 0.5) * (2 * halfWidth - 2);
    return createPawn(x, halfDepth * 0.6);
  });
}

export function createBottleHuntRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & { readonly details: BottleHuntDetails } {
  const move = createAlleyMove(figureCount);
  const { halfWidth, halfDepth } = findYard(figureCount);
  const waiting = createBottleHuntPawns(figureCount);
  const everybody = [...waiting.keys()];
  const supply = Math.round(bottleHunt.bottlesPerFigure * figureCount);
  let nextId = 0;
  const machines = findMachines(figureCount);
  let details: BottleHuntDetails = {
    figureCount,
    bottles: Array.from({ length: supply }, () => throwDown(0)),
    points: everybody.map(() => 0),
    machines: machines.map(() => ({ count: 0, tookAt: 0 })),
  };

  /** Neither inside of a machine nor right in front of it. */
  function isFree(place: Place, distance: number): boolean {
    return machines.every(
      ({ obstacles, counter }) =>
        findDistance(place, counter) > distance &&
        obstacles.every(
          (part) => wayFrom(part, place.x, place.z).distance > 0.45,
        ),
    );
  }

  /** Not at a machine, where whoever waits would get them for nothing. */
  function throwDown(step: number): Bottle {
    for (;;) {
      const x = round((2 * random() - 1) * (halfWidth - 0.7));
      const z = round((2 * random() - 1) * (halfDepth - 0.7));
      if (isFree({ x, z }, 2)) return { id: nextId++, x, z, step };
    }
  }

  /** They roll along with the shove, and into the yard. */
  function spill(pawn: Pawn, count: number, step: number): Bottle[] {
    const { shortestSpill, longestSpill, spillSteps } = bottleHunt;
    const speed = Math.sqrt(pawn.velocityX ** 2 + pawn.velocityZ ** 2) || 1;
    const toMiddle = Math.max(1, findDistance(pawn, middle));
    const way = {
      x: (0.8 * pawn.velocityX) / speed - (0.4 * pawn.x) / toMiddle,
      z: (0.8 * pawn.velocityZ) / speed - (0.4 * pawn.z) / toMiddle,
    };
    const limit = (value: number, most: number) =>
      round(Math.min(most, Math.max(-most, value)));
    const from = { x: pawn.x, z: pawn.z };
    return Array.from({ length: count }, () => {
      const bottle = { id: nextId++, step: step + spillSteps, from };
      for (let attempt = 0; attempt < 12; attempt++) {
        const reach = shortestSpill + random() * (longestSpill - shortestSpill);
        const aside = (2 * random() - 1) * 1.1;
        const x = pawn.x + (way.x - way.z * aside) * reach;
        const z = pawn.z + (way.z + way.x * aside) * reach;
        const place = {
          x: limit(x, halfWidth - 0.5),
          z: limit(z, halfDepth - 0.5),
        };
        // Nothing gets lost inside of a machine.
        if (isFree(place, 0)) return { ...bottle, ...place };
      }
      return { ...bottle, ...from };
    });
  }

  /** Whoever is shoved loses the top of their tower. */
  function dropLoads(before: readonly Pawn[], moved: Pawn[], step: number) {
    moved.forEach((pawn, position) => {
      const isShoved =
        pawn.staggerSteps > (before[position]?.staggerSteps ?? 0);
      if (!isShoved || findLoad(pawn) === 0) return;
      const fallen = countSpilled(findLoad(pawn));
      const bottles = [...details.bottles, ...spill(pawn, fallen, step)];
      details = { ...details, bottles };
      moved[position] = withLoad(pawn, findLoad(pawn) - fallen);
    });
  }

  function pickUp(moved: Pawn[], step: number): void {
    const { pickUpDistance, largestLoad } = bottleHunt;
    const left = details.bottles.filter((bottle) => {
      if (step < bottle.step) return true;
      const [closest] = everybody
        .filter((position) => {
          const pawn = moved[position] as Pawn;
          return (
            pawn.staggerSteps === 0 &&
            // Whoever has just shoved has no hand free. Otherwise, robbing
            // others would pay more than looking for bottles.
            pawn.shoveCoolDownSteps === 0 &&
            pawn.y < 0.6 &&
            findLoad(pawn) < largestLoad &&
            findDistance(pawn, bottle) < pickUpDistance
          );
        })
        .toSorted(
          (one, other) =>
            findDistance(moved[one] as Pawn, bottle) -
            findDistance(moved[other] as Pawn, bottle),
        );
      if (closest === undefined) return true;
      const pawn = moved[closest] as Pawn;
      moved[closest] = withLoad(pawn, findLoad(pawn) + 1);
      return false;
    });
    if (left.length < details.bottles.length) {
      details = { ...details, bottles: left };
    }
  }

  /** Throws down another one if there are too few of them around. */
  function resupply(moved: readonly Pawn[], step: number): void {
    if (step % bottleHunt.supplySteps !== 0) return;
    const carried = moved.reduce((sum, pawn) => sum + findLoad(pawn), 0);
    // Whoever hoards gets less and less, but the ground is never empty.
    const around = details.bottles.length + carried * bottleHunt.hoardShare;
    if (around >= supply) return;
    const bottle = throwDown(step + bottleHunt.fallSteps);
    details = { ...details, bottles: [...details.bottles, bottle] };
  }

  function changeMachine(index: number, state: MachineState): void {
    details = {
      ...details,
      machines: details.machines.map((other, at) =>
        at === index ? state : other,
      ),
    };
  }

  /** The money comes at the end, for everything the machine has taken. */
  function payOut(index: number, step: number): void {
    const state = details.machines[index] as MachineState;
    const { customer: position, count, tookAt } = state;
    if (position === undefined) return;
    if (count === 0) {
      const { customer: _, ...others } = state;
      return changeMachine(index, others);
    }
    const points = details.points.map((money, at) =>
      at === position ? money + count : money,
    );
    details = { ...details, points };
    const paid = { position, count, step };
    changeMachine(index, { count: 0, tookAt, paid });
  }

  /** One after the other. Whoever is served stays until the last bottle. */
  function serve(moved: Pawn[], index: number, step: number): void {
    const machine = machines[index] as Machine;
    const isWaiting = (position: number) => {
      const pawn = moved[position] as Pawn;
      const isAble = pawn.staggerSteps === 0 && pawn.y === 0;
      return isAble && findLoad(pawn) > 0 && isAtCounter(pawn, machine);
    };
    const { customer: last } = details.machines[index] as MachineState;
    if (last !== undefined && !isWaiting(last)) payOut(index, step);
    const state = details.machines[index] as MachineState;
    const { feedSteps, greetSteps } = bottleHunt;
    if (state.customer === undefined) {
      const wayTo = (position: number) =>
        findDistance(moved[position] as Pawn, machine.counter);
      const [customer] = everybody
        .filter(isWaiting)
        .toSorted((one, other) => wayTo(one) - wayTo(other));
      if (customer === undefined) return;
      const tookAt = step + greetSteps - feedSteps;
      return changeMachine(index, { ...state, customer, count: 0, tookAt });
    }
    if (step - state.tookAt < feedSteps) return;
    const pawn = moved[state.customer] as Pawn;
    moved[state.customer] = withLoad(pawn, findLoad(pawn) - 1);
    changeMachine(index, { ...state, count: state.count + 1, tookAt: step });
  }

  return {
    pawns: waiting,
    get details() {
      return details;
    },
    step(pawns, inputs, step) {
      const moved = move(pawns, inputs, step);
      if (details.isOver) return moved;
      dropLoads(pawns, moved, step);
      pickUp(moved, step);
      for (const index of machines.keys()) serve(moved, index, step);
      resupply(moved, step);
      if (step >= bottleHunt.lastStep) {
        for (const index of machines.keys()) payOut(index, step);
        details = { ...details, isOver: true };
      }
      return moved;
    },
    get isOver() {
      return details.isOver === true;
    },
    rank() {
      const { points } = details;
      return [...new Set(points)]
        .toSorted((one, other) => other - one)
        .map((count) => everybody.filter((at) => points[at] === count));
    },
  };
}
