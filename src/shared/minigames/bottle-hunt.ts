// Pfandjagd: an alley full of empty bottles and two machines that take them back.
// Whoever carries many gets slow, whoever is shoved drops most of them, and the
// machines take their time and jam.

import {
  createPawn,
  idle,
  movePawns,
  round,
  shoveCoolDown,
  stepsPerSecond,
  type Arena,
  type Input,
  type MovePawns,
  type Obstacle,
  type Pawn,
} from "../movement.ts";
import { drawInteger } from "../random.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";

/** Every number of the rules. Lengths are in meters. */
export const bottleHunt = {
  lastStep: 40 * stepsPerSecond,
  halfDepth: 3.5,
  /** So close, somebody picks up a bottle without doing anything. */
  pickUpDistance: 0.8,
  /** Every bottle takes away so much of somebody's pace, */
  weight: 0.075,
  /** but nobody gets slower than this. */
  slowest: 0.3,
  /** More than this, nobody can balance. */
  largestLoad: 10,
  /** How many bottles lie around for every figure, as long as nobody hoards. */
  bottlesPerFigure: 3,
  /** So much of a carried bottle counts as if it lay around. */
  hoardShare: 0.35,
  /** Somebody up there throws another one so often. */
  supplySteps: 9,
  /** How long a bottle is in the air, from a balcony or from a shoved figure. */
  fallSteps: 26,
  spillSteps: 15,
  /** How far they roll, always a bit away from the machine. */
  shortestSpill: 1.4,
  longestSpill: 3.8,
  /** So much of a tower falls down after a shove, */
  spillShare: 0.6,
  /** and so much of that stays whole. */
  wholeShare: 0.6,
  /** After so many bottles in a row, the machine pays one more for each. */
  bonusSize: 2,
  /** The machine takes one bottle, and then thinks about it for so long. */
  feedSteps: 7,
  /** Before the first one of a customer, it thinks even longer. */
  greetSteps: 24,
  /** After so many bottles it jams. */
  fewestUntilJam: 7,
  mostUntilJam: 13,
  /** So many kicks help. */
  kicksNeeded: 3,
  /** In the last seconds, everything counts double. */
  finalSteps: 10 * stepsPerSecond,
} as const;

const [machineHalfWidth, machineHalfDepth] = [1.1, 0.7];
/** Whoever wants something from a machine has to stand in front of it. */
const counterHalfWidth = 0.95;
export const counterFromZ = 2 * machineHalfDepth - bottleHunt.halfDepth;
export const counterToZ = counterFromZ + 1.35;

export function findAlleyHalfWidth(figureCount: number): number {
  return 4.6 + 0.35 * figureCount;
}

/**
 * Both stand at the wall. With a single one, whoever camps there and shoves
 * everybody away would win.
 */
export function findMachines(figureCount: number): Obstacle[] {
  const x = round(findAlleyHalfWidth(figureCount) * 0.56);
  return [-x, x].map((x) => ({
    x,
    z: machineHalfDepth - bottleHunt.halfDepth,
    halfWidth: machineHalfWidth,
    halfDepth: machineHalfDepth,
    // Nobody jumps on top of it.
    height: 9,
  }));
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
  /** How many bottles this customer has already brought, one after the other. */
  readonly streak: number;
  /** When it took the last bottle. Later than now for a new customer. */
  readonly tookAt: number;
  /** How many kicks are still needed. 0 as long as it works. */
  readonly kicksLeft: number;
  /** When somebody kicked it the last time. */
  readonly kickedAt?: number;
}

/** What pages have to know. How many bottles somebody has is in the pawns. */
export interface BottleHuntDetails {
  readonly figureCount: number;
  readonly bottles: readonly Bottle[];
  /** By the position of the pawns, in bottles. */
  readonly points: readonly number[];
  /** From left to right. */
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

export function isAtCounter(
  { x, z }: Pick<Pawn, "x" | "z">,
  machine: Pick<Obstacle, "x">,
): boolean {
  return (
    Math.abs(x - machine.x) <= counterHalfWidth &&
    z >= counterFromZ &&
    z <= counterToZ
  );
}

/**
 * How much the next bottle brings, after so many of the same customer. So it is
 * worth it to carry a tower instead of one bottle after the other.
 */
export function findWorth(streak: number, step: number): number {
  const isFinal = step > bottleHunt.lastStep - bottleHunt.finalSteps;
  const worth = 1 + Math.floor(streak / bottleHunt.bonusSize);
  return isFinal ? 2 * worth : worth;
}

/** Walks through the alley, as slowly as the bottles allow. */
export function createAlleyMove(figureCount: number): MovePawns {
  const arena: Arena = {
    halfWidth: findAlleyHalfWidth(figureCount),
    halfDepth: bottleHunt.halfDepth,
    edge: "WALL",
    obstacles: findMachines(figureCount),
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

/** In a row in front of the machines. */
export function createBottleHuntPawns(figureCount: number): Pawn[] {
  const width = 2 * findAlleyHalfWidth(figureCount) - 2.4;
  return Array.from({ length: figureCount }, (_, position) => {
    const x = ((position + 0.5) / figureCount - 0.5) * width;
    return createPawn(x, 2.2);
  });
}

export function createBottleHuntRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & { readonly details: BottleHuntDetails } {
  const move = createAlleyMove(figureCount);
  const halfWidth = findAlleyHalfWidth(figureCount);
  const waiting = createBottleHuntPawns(figureCount);
  const everybody = [...waiting.keys()];
  const supply = Math.round(bottleHunt.bottlesPerFigure * figureCount);
  let nextId = 0;
  const machines = findMachines(figureCount);
  const untilJam = machines.map(drawUntilJam);
  let details: BottleHuntDetails = {
    figureCount,
    bottles: Array.from({ length: supply }, () => throwDown(0)),
    points: everybody.map(() => 0),
    machines: machines.map(() => ({ streak: 0, tookAt: 0, kicksLeft: 0 })),
  };

  function drawUntilJam(): number {
    const { fewestUntilJam, mostUntilJam } = bottleHunt;
    return drawInteger(random, fewestUntilJam, mostUntilJam);
  }

  function isBetweenMachines({ x, z }: { x: number; z: number }): boolean {
    return machines.some(
      (machine) =>
        Math.abs(x - machine.x) < machine.halfWidth + 0.4 &&
        z < counterFromZ + 0.4,
    );
  }

  /** Not at a machine, where whoever waits would get them for nothing. */
  function throwDown(step: number): Bottle {
    for (;;) {
      const x = round((2 * random() - 1) * (halfWidth - 0.6));
      const z = round((2 * random() - 1) * (bottleHunt.halfDepth - 0.6));
      const isAway = machines.every(
        (machine) => Math.abs(x - machine.x) > 1.6 || z > counterToZ + 0.6,
      );
      if (isAway) return { id: nextId++, x, z, step };
    }
  }

  /** They roll along with the shove, but never to whoever waits at a machine. */
  function spill(pawn: Pawn, fallen: number, step: number): Bottle[] {
    const { shortestSpill, longestSpill, spillSteps, halfDepth } = bottleHunt;
    const speed = Math.sqrt(pawn.velocityX ** 2 + pawn.velocityZ ** 2) || 1;
    const way = {
      x: (0.8 * pawn.velocityX) / speed,
      z: (0.8 * pawn.velocityZ) / speed + 0.5,
    };
    const count = Math.ceil(fallen * bottleHunt.wholeShare);
    return Array.from({ length: count }, () => {
      const reach = shortestSpill + random() * (longestSpill - shortestSpill);
      const aside = (2 * random() - 1) * 1.1;
      const limit = (value: number, most: number) =>
        round(Math.min(most, Math.max(-most, value)));
      const x = limit(
        pawn.x + (way.x - way.z * aside) * reach,
        halfWidth - 0.5,
      );
      const z = limit(
        pawn.z + (way.z + way.x * aside) * reach,
        halfDepth - 0.5,
      );
      return {
        id: nextId++,
        x,
        // Nothing gets lost inside of a machine.
        z: isBetweenMachines({ x, z }) ? round(counterFromZ + 0.4) : z,
        step: step + spillSteps,
        from: { x: pawn.x, z: pawn.z },
      };
    });
  }

  /** Whoever is shoved loses the upper part of their tower. */
  function dropLoads(before: readonly Pawn[], moved: Pawn[], step: number) {
    moved.forEach((pawn, position) => {
      const isShoved =
        pawn.staggerSteps > (before[position]?.staggerSteps ?? 0);
      if (!isShoved || findLoad(pawn) === 0) return;
      const fallen = Math.ceil(findLoad(pawn) * bottleHunt.spillShare);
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

  function changeMachine(index: number, change: Partial<MachineState>): void {
    details = {
      ...details,
      machines: details.machines.map((state, other) =>
        other === index ? { ...state, ...change } : state,
      ),
    };
  }

  /** Whoever shoves a machine kicks it. */
  function kick(
    before: readonly Pawn[],
    moved: readonly Pawn[],
    step: number,
  ): void {
    machines.forEach((machine, index) => {
      const { kicksLeft: missing } = details.machines[index] as MachineState;
      if (missing === 0) return;
      const kicks = everybody.filter((position) => {
        const pawn = moved[position] as Pawn;
        return (
          pawn.shoveCoolDownSteps === shoveCoolDown &&
          (before[position]?.shoveCoolDownSteps ?? 0) < shoveCoolDown &&
          isAtCounter(pawn, machine) &&
          pawn.facingZ < -0.5
        );
      }).length;
      if (kicks === 0) return;
      const kicksLeft = Math.max(0, missing - kicks);
      if (kicksLeft === 0) untilJam[index] = drawUntilJam();
      changeMachine(index, { kicksLeft, kickedAt: step, tookAt: step });
    });
  }

  /** One after the other. Whoever is served stays until something happens. */
  function serve(moved: Pawn[], index: number, step: number): void {
    const machine = machines[index] as Obstacle;
    const state = details.machines[index] as MachineState;
    const isWaiting = (position: number) => {
      const pawn = moved[position] as Pawn;
      const isAble = pawn.staggerSteps === 0 && pawn.y === 0;
      return isAble && findLoad(pawn) > 0 && isAtCounter(pawn, machine);
    };
    const wayTo = (position: number) =>
      Math.abs((moved[position]?.x ?? 0) - machine.x);
    const { customer: last } = state;
    const isStillThere = last !== undefined && isWaiting(last);
    const customer = isStillThere
      ? last
      : everybody
          .filter(isWaiting)
          .toSorted((one, other) => wayTo(one) - wayTo(other))[0];
    const { feedSteps, greetSteps } = bottleHunt;
    if (customer !== last) {
      const tookAt = step + greetSteps - feedSteps;
      return changeMachine(index, { customer, streak: 0, tookAt });
    }
    const isReady = step - state.tookAt >= feedSteps;
    if (customer === undefined || state.kicksLeft > 0 || !isReady) return;
    const pawn = moved[customer] as Pawn;
    moved[customer] = withLoad(pawn, findLoad(pawn) - 1);
    const { streak } = state;
    const worth = findWorth(streak, step);
    const points = details.points.map((count, position) =>
      position === customer ? count + worth : count,
    );
    details = { ...details, points };
    const left = (untilJam[index] ?? 0) - 1;
    untilJam[index] = left;
    changeMachine(index, {
      streak: streak + 1,
      tookAt: step,
      kicksLeft: left === 0 ? bottleHunt.kicksNeeded : 0,
    });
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
      kick(pawns, moved, step);
      pickUp(moved, step);
      for (const index of machines.keys()) serve(moved, index, step);
      resupply(moved, step);
      if (step >= bottleHunt.lastStep) details = { ...details, isOver: true };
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

function findDistance(
  one: Pick<Pawn, "x" | "z">,
  other: Pick<Pawn, "x" | "z">,
): number {
  const [x, z] = [one.x - other.x, one.z - other.z];
  return Math.sqrt(x * x + z * z);
}
