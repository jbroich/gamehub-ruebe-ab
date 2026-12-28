// Saftpresse: a huge plate hangs above everybody, and only below its holes it is
// safe. An operator steers it, drops it, and gets another one for the next time.
// But there are only a few of them, so every wasted one counts. Whoever is not in a hole becomes juice for a while. If enough juice gets
// together in time, the operators win.
//
// How a slow connection stays fair
//
// Every page shows its own figure at once and all others in the past, so a plate
// arrives a bit later for whoever has a slow connection. Everybody is judged at
// the moment in which the plate arrives on their own screen, by where they are
// then. An operator moves the plate without any delay, because it belongs to the
// own pawn.

import {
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
import type { Random } from "../random.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";
import { Sight } from "./sight.ts";
import { countSmallerTeam } from "./teams.ts";

/** Every number of the rules. Meters, seconds and steps. */
export const juicePress = {
  duration: 40 * stepsPerSecond,
  /** Half of what a single press covers, alone or with a second one. */
  halfWidths: { alone: 4.3, both: 3.3 },
  halfDepth: 2.5,
  /** How far a plate can be moved to every side. */
  reach: { x: 1.25, z: 0.75 },
  speed: 5.2,
  acceleration: 22,
  holeRadius: 1,
  /** Whoever is this close to the middle of a hole is safe. */
  safeRadius: 0.8,
  /** Between two holes of a plate. */
  holeDistance: 2.1,
  /** It gives a jerk first, and then it falls. Nobody steers it anymore. */
  fallSteps: 12,
  downSteps: 13,
  /** The next plate can be steered already, but not dropped. */
  riseSteps: 24,
  /** So long, whoever was hit is as flat as a coaster, */
  flatSteps: 42,
  /** and gets this much time to find a hole. */
  graceSteps: 24,
  /** How many plates an operator has, alone or with a colleague. */
  plateCounts: { alone: 16, both: 13 },
  /**
   * How many holes a plate has. If the operators already have more juice than
   * they should have by then, the next one gets one more, and otherwise one
   * less. So nobody has lost until the last plate has fallen.
   */
  holes: { usual: 2, most: 3, fewest: 1 },
  /** How much more or less juice that takes. */
  lead: 0.8,
  /** How much juice the operators need, one against three and two against four. */
  goals: { alone: 11, both: 12 },
} as const;

export interface Spot {
  readonly x: number;
  readonly z: number;
}

/** The holes of a plate, seen from its middle. */
export type Plate = readonly Spot[];

export interface JuicePressNews {
  readonly step: number;
  readonly position: number;
}

export interface JuicePressDetails {
  figureCount: number;
  /** For every press, all plates so far. Never the next one. */
  plates: readonly (readonly Plate[])[];
  /** By position, when somebody was squashed last. */
  squashedAt: readonly (number | null)[];
  juice: number;
  /** Only the latest ones. */
  news: readonly JuicePressNews[];
}

const rememberedNews = 8;

export function countPresses(figureCount: number): number {
  return countSmallerTeam(figureCount);
}

export function isOperator(position: number, figureCount: number): boolean {
  return position < countPresses(figureCount);
}

export function findGoal(figureCount: number): number {
  const { alone, both } = juicePress.goals;
  return countPresses(figureCount) > 1 ? both : alone;
}

/** How many plates every operator gets. */
export function countPlates(figureCount: number): number {
  const { alone, both } = juicePress.plateCounts;
  return countPresses(figureCount) > 1 ? both : alone;
}

export function findHalfWidth(figureCount: number): number {
  const { alone, both } = juicePress.halfWidths;
  return countPresses(figureCount) > 1 ? both : alone;
}

/** The middle of what a press covers. */
export function findPressX(press: number, figureCount: number): number {
  if (countPresses(figureCount) === 1) return 0;
  return (press === 0 ? -1 : 1) * findHalfWidth(figureCount);
}

/** Below which press somebody is. */
export function findPressBelow(x: number, figureCount: number): number {
  return countPresses(figureCount) > 1 && x > 0 ? 1 : 0;
}

export type PressPhase = "UP" | "FALLING" | "DOWN" | "RISING";
const phases: readonly PressPhase[] = ["UP", "FALLING", "DOWN", "RISING"];

export interface Press {
  /** How far the plate is from the middle of its press. */
  readonly x: number;
  readonly z: number;
  readonly velocityX: number;
  readonly velocityZ: number;
  readonly phase: PressPhase;
  /** For how many steps already. */
  readonly phaseSteps: number;
  /** Which one of the plates of this press hangs there. */
  readonly plate: number;
  readonly isKeyDown: boolean;
}

export function readPress({ ride }: Pawn): Press {
  const [x = 0, z = 0, velocityX = 0, velocityZ = 0] = ride?.gauges ?? [];
  const [phase = 0, phaseSteps = 0, plate = 0, key = 0] = ride?.marks ?? [];
  return {
    x,
    z,
    velocityX,
    velocityZ,
    phase: phases[phase] ?? "UP",
    phaseSteps,
    plate,
    isKeyDown: key === 1,
  };
}

function writePress(pawn: Pawn, press: Press): Pawn {
  const { x, z, velocityX, velocityZ, phase, phaseSteps, plate } = press;
  return {
    ...pawn,
    ride: {
      gauges: [x, z, velocityX, velocityZ].map(round),
      marks: [
        phases.indexOf(phase),
        Math.min(phaseSteps, 999),
        plate,
        press.isKeyDown ? 1 : 0,
      ],
    },
  };
}

/** Where the holes of a press are right now, in the arena. */
export function findHoles(
  pawns: readonly Pawn[],
  plates: readonly (readonly Plate[])[],
  press: number,
): Spot[] {
  const operator = pawns[press];
  if (!operator) return [];
  const { x, z, plate } = readPress(operator);
  const middle = findPressX(press, pawns.length);
  return (plates[press]?.[plate] ?? []).map((hole) => ({
    x: middle + x + hole.x,
    z: z + hole.z,
  }));
}

/** To the middle of the closest hole. */
export function findWayToHole(place: Spot, holes: readonly Spot[]): number {
  const distances = holes.map(({ x, z }) => {
    const [aside, ahead] = [place.x - x, place.z - z];
    return Math.sqrt(aside * aside + ahead * ahead);
  });
  return Math.min(Infinity, ...distances);
}

/** Next to the presses, where no plate ever hides them. */
export const operatorPlace = { away: 1.15, z: 1.1 } as const;

export function createJuicePressPawns(figureCount: number): Pawn[] {
  const pressCount = countPresses(figureCount);
  const runnerCount = figureCount - pressCount;
  const halfWidth = findHalfWidth(figureCount) * pressCount;
  return Array.from({ length: figureCount }, (_, position) => {
    if (position < pressCount) {
      const side = position === 0 ? -1 : 1;
      const x = side * (halfWidth + operatorPlace.away);
      return writePress(createPawn(x, operatorPlace.z), {
        x: 0,
        z: 0,
        velocityX: 0,
        velocityZ: 0,
        phase: "UP",
        phaseSteps: 0,
        plate: 0,
        isKeyDown: false,
      });
    }
    const share = (position - pressCount + 0.5) / runnerCount - 0.5;
    return createPawn(share * 1.3 * halfWidth, 1);
  });
}

/** Operators steer their plate, runners run. Pages do the same. */
export function createJuicePressMove(
  figureCount: number,
  readPlates: () => readonly (readonly Plate[])[],
): MovePawns {
  const pressCount = countPresses(figureCount);
  const plateCount = countPlates(figureCount);
  const arena: Arena = {
    halfWidth: findHalfWidth(figureCount) * pressCount,
    halfDepth: juicePress.halfDepth,
    edge: "WALL",
  };
  return (pawns, inputs) => {
    const presses = pawns
      .slice(0, pressCount)
      .map((pawn, position) =>
        operate(pawn, inputs[position] ?? idle, plateCount),
      );
    const runners = movePawns(
      pawns.slice(pressCount),
      inputs.slice(pressCount).map(({ seenPawns, ...input }) => ({
        ...input,
        // Runners only shove each other, so nobody else counts.
        ...(seenPawns && { seenPawns: seenPawns.slice(pressCount) }),
      })),
      arena,
      [...pawns.keys()].slice(pressCount),
    );
    const moved = [...presses, ...runners];
    return moved.map((pawn, position) => {
      const before = pawns[position];
      if (position < pressCount || !before) return pawn;
      const press = findPressBelow(before.x, figureCount);
      const holes = findHoles(moved, readPlates(), press);
      const isDown = readPress(presses[press] as Pawn).phase === "DOWN";
      return isDown ? keepInHole(before, pawn, holes) : pawn;
    });
  };
}

/** Whoever stands in a hole cannot leave it through the plate around it. */
function keepInHole(before: Pawn, pawn: Pawn, holes: readonly Spot[]): Pawn {
  const { safeRadius } = juicePress;
  const hole = holes.find((one) => findWayToHole(before, [one]) <= safeRadius);
  if (!hole) return pawn;
  const distance = findWayToHole(pawn, [hole]);
  if (distance <= safeRadius) return pawn;
  // A bit less, or rounding would push them out.
  const share = (safeRadius - 0.002) / distance;
  return {
    ...pawn,
    x: round(hole.x + (pawn.x - hole.x) * share),
    z: round(hole.z + (pawn.z - hole.z) * share),
    velocityX: 0,
    velocityZ: 0,
  };
}

function operate(pawn: Pawn, input: Input, plateCount: number): Pawn {
  const press = readPress(pawn);
  const { fallSteps, downSteps, riseSteps } = juicePress;
  const isKeyDown = input.jump || input.shove;
  const isPressed = isKeyDown && !press.isKeyDown;
  const phaseSteps = press.phaseSteps + 1;
  const enter = (phase: PressPhase, changes: Partial<Press> = {}) =>
    writePress(pawn, { ...press, isKeyDown, phase, phaseSteps: 0, ...changes });
  const stopped = { velocityX: 0, velocityZ: 0 };
  switch (press.phase) {
    case "FALLING":
      if (phaseSteps >= fallSteps) return enter("DOWN");
      break;
    case "DOWN":
      if (phaseSteps < downSteps) break;
      return enter("RISING", { plate: press.plate + 1 });
    case "RISING":
      if (phaseSteps >= riseSteps) return enter("UP", steer(press, input));
      return writePress(pawn, {
        ...press,
        ...steer(press, input),
        isKeyDown,
        phaseSteps,
      });
    case "UP":
      // Nothing is left to drop.
      if (isPressed && press.plate < plateCount) {
        return enter("FALLING", stopped);
      }
      return writePress(pawn, {
        ...press,
        ...steer(press, input),
        isKeyDown,
        phaseSteps,
      });
  }
  return writePress(pawn, { ...press, ...stopped, isKeyDown, phaseSteps });
}

type Motion = Pick<Press, "x" | "z" | "velocityX" | "velocityZ">;

function steer({ x, z, velocityX, velocityZ }: Press, input: Input): Motion {
  const { speed, acceleration, reach } = juicePress;
  const length = Math.sqrt(input.x * input.x + input.z * input.z);
  const scale = length > 0 ? speed / Math.max(1, length) : 0;
  const missingX = input.x * scale - velocityX;
  const missingZ = input.z * scale - velocityZ;
  const missing = Math.sqrt(missingX * missingX + missingZ * missingZ);
  const share =
    missing > 0 ? Math.min(1, acceleration / stepsPerSecond / missing) : 0;
  const nextX = velocityX + missingX * share;
  const nextZ = velocityZ + missingZ * share;
  const placeX = x + nextX / stepsPerSecond;
  const placeZ = z + nextZ / stepsPerSecond;
  const isInX = Math.abs(placeX) < reach.x;
  const isInZ = Math.abs(placeZ) < reach.z;
  return {
    x: isInX ? placeX : Math.sign(placeX) * reach.x,
    z: isInZ ? placeZ : Math.sign(placeZ) * reach.z,
    velocityX: isInX ? nextX : 0,
    velocityZ: isInZ ? nextZ : 0,
  };
}

/** @param lead By how much juice the operators are ahead of their plan. */
export function countHoles(lead: number): number {
  const { holes, lead: enough } = juicePress;
  if (lead > enough) return holes.most;
  return lead < -enough ? holes.fewest : holes.usual;
}

/** Holes that are far enough from each other, and always within the press. */
export function drawPlate(
  random: Random,
  count: number,
  figureCount: number,
): Plate {
  const { holeDistance, reach, halfDepth, safeRadius } = juicePress;
  const mostX = findHalfWidth(figureCount) - reach.x - safeRadius;
  const mostZ = halfDepth - reach.z - safeRadius;
  let best: readonly Spot[] = [];
  // Whoever begins at the wrong place has no room left for the last hole.
  for (let trial = 0; best.length < count && trial < 200; trial++) {
    const plate: Spot[] = [];
    for (let hole = 0; hole < count; hole++) {
      const place = {
        x: round((2 * random() - 1) * mostX),
        z: round((2 * random() - 1) * mostZ),
      };
      if (findWayToHole(place, plate) >= holeDistance) plate.push(place);
    }
    if (plate.length > best.length) best = plate;
  }
  return best;
}

export function createJuicePressRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & { readonly details: JuicePressDetails } {
  const pressCount = countPresses(figureCount);
  const plateCount = countPlates(figureCount);
  const goal = findGoal(figureCount);
  let details: JuicePressDetails = {
    figureCount,
    plates: Array.from({ length: pressCount }, () => [
      // Everybody has to get to know it first.
      drawPlate(random, juicePress.holes.most, figureCount),
    ]),
    squashedAt: Array.from({ length: figureCount }, () => null),
    juice: 0,
    news: [],
  };
  const move = createJuicePressMove(figureCount, () => details.plates);
  const sight = new Sight(figureCount);
  /** Plates that somebody still has to see arrive. */
  let impacts: {
    readonly press: number;
    readonly step: number;
    readonly holes: readonly Spot[];
    readonly waiting: Set<number>;
  }[] = [];
  let isOver = false;

  function squash(position: number, step: number): void {
    details = {
      ...details,
      juice: details.juice + 1,
      squashedAt: details.squashedAt.map((before, at) =>
        at === position ? step : before,
      ),
      news: [...details.news, { step, position }].slice(-rememberedNews),
    };
  }

  /** How many of all plates are gone, from 0 to 1. */
  function findUsedShare(pawns: readonly Pawn[]): number {
    const used = pawns
      .slice(0, pressCount)
      .reduce((sum, pawn) => sum + readPress(pawn).plate, 0);
    return used / (pressCount * plateCount);
  }

  /** Everybody who sees the plate arrive in this step. Returns who was hit. */
  function judge(pawns: readonly Pawn[], step: number): Set<number> {
    const hit = new Set<number>();
    for (const { press, step: arrival, holes, waiting } of impacts) {
      for (const position of [...waiting]) {
        const pawn = pawns[position];
        if (!pawn || sight.of(position) < arrival) continue;
        waiting.delete(position);
        const { flatSteps, graceSteps, safeRadius } = juicePress;
        const since = step - (details.squashedAt[position] ?? -Infinity);
        const isSpared = since < flatSteps + graceSteps;
        const isBelow = findPressBelow(pawn.x, figureCount) === press;
        const isSafe = findWayToHole(pawn, holes) <= safeRadius;
        if (isSpared || !isBelow || isSafe) continue;
        hit.add(position);
        squash(position, step);
      }
    }
    impacts = impacts.filter(({ waiting }) => waiting.size > 0);
    return hit;
  }

  return {
    pawns: createJuicePressPawns(figureCount),
    get details() {
      return details;
    },
    step(pawns, inputs, step) {
      const moved = move(pawns, inputs, step);
      if (isOver) return moved;
      sight.update(inputs, step);
      for (let press = 0; press < pressCount; press++) {
        const { phase, phaseSteps, plate } = readPress(moved[press] as Pawn);
        if (phaseSteps > 0) continue;
        if (phase === "DOWN") {
          const holes = findHoles(moved, details.plates, press);
          const runners = [...moved.keys()].filter((at) => at >= pressCount);
          impacts.push({ press, step, holes, waiting: new Set(runners) });
        } else if (phase === "RISING" && plate < plateCount) {
          const used = findUsedShare(moved);
          const holeCount = countHoles(details.juice - goal * used);
          const next = drawPlate(random, holeCount, figureCount);
          const plates = details.plates.map((known, at) =>
            at === press ? [...known, next] : known,
          );
          details = { ...details, plates };
        }
      }
      const hit = judge(moved, step);
      const isEmpty = moved
        .slice(0, pressCount)
        .every((pawn) => readPress(pawn).plate >= plateCount);
      isOver =
        details.juice >= goal ||
        step >= juicePress.duration ||
        (isEmpty && impacts.length === 0);
      return moved.map((pawn, position) =>
        hit.has(position)
          ? {
              ...pawn,
              velocityX: 0,
              velocityZ: 0,
              staggerSteps: juicePress.flatSteps,
            }
          : pawn,
      );
    },
    get isOver() {
      return isOver;
    },
    rank() {
      const everybody = Array.from({ length: figureCount }, (_, at) => at);
      const operators = everybody.slice(0, pressCount);
      const runners = everybody.slice(pressCount);
      return details.juice >= goal
        ? [operators, runners]
        : [runners, operators];
    },
  };
}
