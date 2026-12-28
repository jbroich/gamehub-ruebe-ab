// Kurzschluss: a floor of metal plates between two rubber mats. The live ones
// light up for a moment, then everybody has to get across without them.

import {
  createPawn,
  movePawns,
  type Arena,
  type Input,
  type Obstacle,
  type Pawn,
} from "../movement.ts";
import { drawFrom, drawInteger, type Random } from "../random.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";

/** Every number of the rules. Lengths are in meters, times in steps. */
export const shortCircuit = {
  /** Large enough that two can pass each other on one plate. */
  plateSize: 1.7,
  /** So many plates lie between the two mats. */
  columnCount: 5,
  /** Six figures fit next to each other in front of them. */
  rowCount: 4,
  matWidth: 2.1,
  /** Between two plates. Nobody gets a shock for touching only the edge. */
  seam: 0.15,
  /** The first plates light up once everybody can see them behind the "Los!". */
  firstFlashAt: 24,
  /** Between going dark and the barrier, so that nobody runs by the light. */
  darkSteps: 12,
  /** Between everybody being across and the end of the round. */
  arrivalSteps: 12,
  /** Between the end of a round and the next flash. The whole floor is live. */
  pauseSteps: 27,
  /** The barrier is down so long before the next flash. */
  barrierSteps: 6,
  /** Nobody has to remember a way across that is longer than this. */
  longestWay: 9,
  /**
   * From round to round, more plates are live, they show it for a shorter time,
   * and less time is left to get across.
   */
  rounds: [
    { liveCount: 5, flashSteps: 54, walkSteps: 186 },
    { liveCount: 7, flashSteps: 48, walkSteps: 177 },
    { liveCount: 8, flashSteps: 42, walkSteps: 168 },
    { liveCount: 9, flashSteps: 36, walkSteps: 159 },
    { liveCount: 10, flashSteps: 30, walkSteps: 153 },
    { liveCount: 11, flashSteps: 21, walkSteps: 144 },
  ],
} as const;

const { plateSize, columnCount, rowCount, matWidth } = shortCircuit;
const plateCount = columnCount * rowCount;

/** The plates reach from minus this to this in x, then the mats begin. */
export const floorHalfWidth = (columnCount * plateSize) / 2;
export const roomHalfWidth = floorHalfWidth + matWidth;
export const roomHalfDepth = (rowCount * plateSize) / 2;
/** Nobody can jump over the barrier. */
const barrierHeight = 3;

/** Counted row by row, beginning at the far left. */
export function findPlate({ x, z }: Pawn): number | undefined {
  const column = Math.floor((x + floorHalfWidth) / plateSize);
  const row = Math.floor(z / plateSize + rowCount / 2);
  const isPlate =
    column >= 0 && column < columnCount && row >= 0 && row < rowCount;
  return isPlate ? row * columnCount + column : undefined;
}

export function findPlateCenter(plate: number): { x: number; z: number } {
  const column = plate % columnCount;
  const row = Math.floor(plate / columnCount);
  return {
    x: (column + 0.5) * plateSize - floorHalfWidth,
    z: (row + 0.5 - rowCount / 2) * plateSize,
  };
}

/** The plate somebody stands on, unless it is only its edge. */
export function findTouchedPlate(pawn: Pawn): number | undefined {
  const plate = findPlate(pawn);
  if (plate === undefined) return undefined;
  const center = findPlateCenter(plate);
  const reach = plateSize / 2 - shortCircuit.seam;
  const isTouched =
    Math.abs(pawn.x - center.x) <= reach &&
    Math.abs(pawn.z - center.z) <= reach;
  return isTouched ? plate : undefined;
}

/** When everything happens in one round, in steps of the game. */
export interface CircuitRound {
  /** Counted from 0. In even rounds, everybody goes to the right. */
  readonly number: number;
  /** In this step, the live plates light up. */
  readonly startsAt: number;
  /** After this step, whoever is not on the other mat gets a shock. */
  readonly endsAt: number;
}

/** When the plates go dark, and after which steps the barrier moves. */
export function findSchedule({ number, startsAt, endsAt }: CircuitRound) {
  const { flashSteps } = findPlan(number);
  const { darkSteps, pauseSteps, barrierSteps } = shortCircuit;
  const darkAt = startsAt + flashSteps;
  return {
    darkAt,
    opensAt: darkAt + darkSteps,
    closesAt: endsAt + pauseSteps - barrierSteps,
  };
}

/** 1 if everybody has to get to the right, otherwise -1. */
export function findGoalSide({ number }: CircuitRound): 1 | -1 {
  return number % 2 === 0 ? 1 : -1;
}

export function isAcross(pawn: Pawn, round: CircuitRound): boolean {
  return pawn.x * findGoalSide(round) >= floorHalfWidth;
}

function findPlan(number: number) {
  const { rounds } = shortCircuit;
  const plan = rounds[Math.min(number, rounds.length - 1)];
  if (!plan) throw new Error("There is no round");
  return plan;
}

/**
 * What pages have to know.
 *
 * Which plates are live is only in here as long as they are lit, and it is drawn
 * from random numbers no page ever sees. So a page that was opened too late does
 * not know them either. What nobody can prevent: a page that was changed for
 * this may write down what it saw, instead of leaving that to its player. The
 * same goes for a photo of the screen.
 *
 * Our generator only has about four billion states. Whoever tries out all of
 * them within a few seconds could tell the later rounds from the first ones.
 * That goes for every game that draws its secrets one after the other.
 */
export interface ShortCircuitDetails {
  /** Which place on the first mat everybody has, in the order of the pawns. */
  places: readonly number[];
  round: CircuitRound;
  /** Missing as soon as nobody can see them anymore. */
  live?: readonly number[];
  /** It is over, so the winner may walk wherever they want. */
  isOff?: true;
}

/** Moves all pawns by one step. Knows nothing about plates that are live. */
export function moveAcross(
  pawns: readonly Pawn[],
  inputs: readonly Input[],
  step: number,
  { round, isOff }: Pick<ShortCircuitDetails, "round" | "isOff">,
): Pawn[] {
  const isOpen = isOff === true || isBarrierOpen(round, step);
  const barrier: Obstacle = {
    x: 0,
    z: 0,
    halfWidth: floorHalfWidth,
    halfDepth: roomHalfDepth,
    height: barrierHeight,
  };
  const arena: Arena = {
    halfWidth: roomHalfWidth,
    halfDepth: roomHalfDepth,
    edge: "WALL",
    ...(!isOpen && { obstacles: [barrier] }),
  };
  // In the air, nobody touches a plate. If that was possible, three jumps would
  // lead across, and nobody would have to remember a way.
  const walks = inputs.map((input) => ({ ...input, jump: false }));
  return movePawns(pawns, walks, arena).map((pawn, index) => {
    const wasAcross = isAcross(pawns[index] ?? pawn, round);
    return isOpen && !isOff && wasAcross ? keepAcross(pawn, round) : pawn;
  });
}

/** Whoever has made it stays there, no matter who shoves them. */
function keepAcross(pawn: Pawn, round: CircuitRound): Pawn {
  if (isAcross(pawn, round)) return pawn;
  const x = findGoalSide(round) * floorHalfWidth;
  return { ...pawn, x, velocityX: 0 };
}

export function isBarrierOpen(round: CircuitRound, step: number): boolean {
  const { opensAt, closesAt } = findSchedule(round);
  return step > opensAt && step <= closesAt;
}

export function createShortCircuitRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & { readonly details: ShortCircuitDetails } {
  const places = shuffle(random, figureCount);
  const lastRound = shortCircuit.rounds.length - 1;
  /** From worst to best. */
  const out: number[][] = [];
  let remaining = Array.from({ length: figureCount }, (_, index) => index);
  let round = planRound(0, shortCircuit.firstFlashAt);
  let live = drawLivePlates(random, 0);
  /** Who got across in this round, and when. */
  let arrivals = new Map<number, number>();
  let step = 0;
  let isOver = false;

  /** Falling is how all games show who is out, so nobody has to send it. */
  function takeOut(moved: readonly Pawn[], isHit: (pawn: Pawn) => boolean) {
    const gone = remaining.filter((index) => isHit(moved[index] as Pawn));
    if (gone.length === 0) return moved;
    out.push(gone);
    remaining = remaining.filter((index) => !gone.includes(index));
    isOver = remaining.length <= 1;
    return moved.map((pawn, index) =>
      gone.includes(index) ? shock(pawn) : pawn,
    );
  }

  function noteArrivals(moved: readonly Pawn[]): void {
    for (const index of remaining) {
      if (!isAcross(moved[index] as Pawn, round)) arrivals.delete(index);
      else if (!arrivals.has(index)) arrivals.set(index, step);
    }
    // Nobody wants to wait for the end of the time if everybody is there.
    if (arrivals.size < remaining.length) return;
    const endsAt = step + shortCircuit.arrivalSteps;
    if (endsAt < round.endsAt) round = { ...round, endsAt };
  }

  /** Whoever is slow meets the current, no matter where they are. */
  function endRound(moved: readonly Pawn[]): readonly Pawn[] {
    const left = takeOut(moved, (pawn) => !isAcross(pawn, round));
    isOver ||= round.number === lastRound;
    return left;
  }

  function beginNextRound(): void {
    round = planRound(round.number + 1, round.endsAt + shortCircuit.pauseSteps);
    live = drawLivePlates(random, round.number);
    arrivals = new Map();
  }

  const rules = {
    pawns: createWaitingPawns(places),
    get details(): ShortCircuitDetails {
      const { startsAt } = round;
      const isLit = step >= startsAt && step < findSchedule(round).darkAt;
      return {
        places,
        round,
        ...(isLit && !isOver && { live: [...live] }),
        ...(isOver && { isOff: true as const }),
      };
    },
    step: (
      pawns: readonly Pawn[],
      inputs: readonly Input[],
      currentStep: number,
    ): Pawn[] => {
      step = currentStep;
      if (!isOver && step === round.endsAt + shortCircuit.pauseSteps) {
        beginNextRound();
      }
      let moved: readonly Pawn[] = moveAcross(
        pawns,
        inputs,
        step,
        rules.details,
      );
      if (isOver) return [...moved];
      if (step > round.endsAt) {
        moved = takeOut(moved, (pawn) => !isAcross(pawn, round));
      } else if (step > findSchedule(round).opensAt) {
        moved = takeOut(moved, (pawn) =>
          live.has(findTouchedPlate(pawn) ?? -1),
        );
        if (!isOver) noteArrivals(moved);
        if (!isOver && step === round.endsAt) moved = endRound(moved);
      }
      return [...moved];
    },
    get isOver() {
      return isOver;
    },
    rank: () =>
      [...rankRemaining(remaining, arrivals), ...out.toReversed()].filter(
        ({ length }) => length > 0,
      ),
  };
  return rules;
}

function planRound(number: number, startsAt: number): CircuitRound {
  const { flashSteps, walkSteps } = findPlan(number);
  const opensAt = startsAt + flashSteps + shortCircuit.darkSteps;
  return { number, startsAt, endsAt: opensAt + walkSteps };
}

/**
 * If the last round leaves more than one, whoever was across first wins. Until
 * somebody is, they are all equal.
 */
function rankRemaining(
  remaining: readonly number[],
  arrivals: ReadonlyMap<number, number>,
): number[][] {
  const timeOf = (index: number) => arrivals.get(index) ?? Infinity;
  const times = new Set(remaining.map(timeOf));
  return [...times]
    .toSorted((one, other) => (one < other ? -1 : 1))
    .map((time) => remaining.filter((index) => timeOf(index) === time));
}

/** Next to each other on the left mat, so that nobody is closer to the goal. */
export function createWaitingPawns(places: readonly number[]): Pawn[] {
  const space = (2 * roomHalfDepth) / places.length;
  const x = -(floorHalfWidth + matWidth / 2);
  return places.map((place) =>
    createPawn(x, (place + 0.5) * space - roomHalfDepth),
  );
}

/** Every number below `count` once, in any order. */
function shuffle(random: Random, count: number): number[] {
  let left = Array.from({ length: count }, (_, index) => index);
  return Array.from({ length: count }, () => {
    const drawn = drawFrom(random, left);
    left = left.filter((other) => other !== drawn);
    return drawn;
  });
}

/**
 * Draws a way across first, and then the live plates next to it. So there always
 * is one, and it is never straight: every row has at least one live plate.
 */
export function drawLivePlates(
  random: Random,
  roundNumber: number,
): ReadonlySet<number> {
  const { liveCount } = findPlan(roundNumber);
  const way = drawWay(random, plateCount - liveCount);
  const live = new Set<number>();
  for (let row = 0; row < rowCount; row++) {
    const first = row * columnCount;
    const plates = Array.from({ length: columnCount }, (_, i) => first + i);
    live.add(
      drawFrom(
        random,
        plates.filter((plate) => !way.has(plate)),
      ),
    );
  }
  while (live.size < liveCount) {
    const plate = drawInteger(random, 0, plateCount - 1);
    if (!way.has(plate)) live.add(plate);
  }
  return live;
}

/** @param longest How many plates it may have at most. */
function drawWay(random: Random, longest: number): ReadonlySet<number> {
  for (;;) {
    const way = new Set<number>();
    let row = drawInteger(random, 0, rowCount - 1);
    let turnCount = 0;
    for (let column = 0; column < columnCount; column++) {
      // Right at the mats, a turn would only be a longer way along them.
      const isInside = column > 0 && column < columnCount - 1;
      const goal =
        isInside && random() < 0.6 ? drawInteger(random, 0, rowCount - 1) : row;
      if (goal !== row) turnCount++;
      for (;;) {
        way.add(row * columnCount + column);
        if (row === goal) break;
        row += Math.sign(goal - row);
      }
    }
    const isBlocked = Array.from({ length: rowCount }, (_, blockedRow) =>
      Array.from({ length: columnCount }, (_, i) => i).some(
        (column) => !way.has(blockedRow * columnCount + column),
      ),
    ).every(Boolean);
    if (
      turnCount >= 2 &&
      isBlocked &&
      way.size <= Math.min(longest, shortCircuit.longestWay)
    )
      return way;
  }
}

function shock(pawn: Pawn): Pawn {
  return { ...pawn, y: -0.1, velocityX: 0, velocityY: 0, velocityZ: 0 };
}
