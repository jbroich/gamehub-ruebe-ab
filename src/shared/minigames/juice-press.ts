// Saftpresse: a huge plate hangs above everybody, and light falls through its
// holes. Whoever stands in the light survives, everybody else becomes juice for
// a while. An operator moves the lights and drops the plate. If enough juice gets
// together before all plates are gone, the operators win.
//
// What everybody sees
//
// The plate must never touch anybody who lives, and never miss anybody who does
// not. So this game is shown like one with vehicles: the plate and all figures at
// the same moment, that of the own pawn, with a guess what the others do. Who is
// hit follows from the pawns alone, so every page knows it at once. A slow
// connection only costs some of the warning before a plate falls, and there is
// enough of that.

import {
  bodyRadius,
  createPawn,
  idle,
  movePawns,
  round,
  stepsPerSecond,
  walkSpeed,
  type Arena,
  type Input,
  type MovePawns,
  type Pawn,
} from "../movement.ts";
import type { Random } from "../random.ts";
import { packKeys, unpackKeys } from "../vehicle.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";
import { countSmallerTeam } from "./teams.ts";

/** Every number of the rules. Meters, seconds and steps. */
export const juicePress = {
  duration: 42 * stepsPerSecond,
  /** Half of what a single press covers, alone or with a second one. */
  halfWidths: { alone: 4.6, both: 3.6 },
  halfDepth: 2.9,
  /** How far a plate can be moved to every side. */
  reach: { x: 1.1, z: 0.75 },
  /** A bit faster than anybody runs, but not for long. */
  speed: 5.5,
  acceleration: 30,
  /**
   * The light on the floor. Whoever stands in it with the middle is safe, and a
   * tiny bit further, because nobody argues with that.
   */
  lightRadius: 1,
  safeRadius: 1.05,
  /** The hole in the steel is wider, so that a whole body fits through. */
  holeRadius: 1.25,
  /** Whoever is safe ends up this close to the middle, and all in the hole. */
  snugRadius: 0.66,
  /** Between two holes of a plate, and between a hole and its edge. */
  holeDistance: 2.62,
  margin: 0.1,
  /** It hisses and shakes first, and then it falls. Nobody steers it anymore. */
  shakeSteps: 5,
  fallSteps: 14,
  /** Before it is down, it reaches the heads. Then it is decided. */
  biteStep: 11,
  downSteps: 12,
  riseSteps: 18,
  /** After so many of them, it is above all heads again. */
  clearStep: 10,
  /** Everybody gets this much time to see the next plate. */
  readySteps: 14,
  /** So long, whoever was hit is as flat as a coaster. */
  flatSteps: 34,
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
  goals: { alone: 14, both: 17 },
} as const;

export interface Spot {
  readonly x: number;
  readonly z: number;
}

/** The holes of a plate, seen from its middle. */
export type Plate = readonly Spot[];

export interface JuicePressDetails {
  figureCount: number;
  /** For every press, all plates so far. Never the next one. */
  plates: readonly (readonly Plate[])[];
  juice: number;
}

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
  /** All keys that are down, see `packKeys`. */
  readonly keys: number;
}

export function readPress({ ride }: Pawn): Press {
  const [x = 0, z = 0, velocityX = 0, velocityZ = 0] = ride?.gauges ?? [];
  const [phase = 0, phaseSteps = 0, plate = 0, keys] = ride?.marks ?? [];
  return {
    x,
    z,
    velocityX,
    velocityZ,
    phase: phases[phase] ?? "UP",
    phaseSteps,
    plate,
    keys: keys ?? packKeys(idle),
  };
}

function writePress(pawn: Pawn, press: Press): Pawn {
  const { x, z, velocityX, velocityZ, phase, phaseSteps, plate, keys } = press;
  return {
    ...pawn,
    ride: {
      gauges: [x, z, velocityX, velocityZ].map(round),
      marks: [phases.indexOf(phase), Math.min(phaseSteps, 999), plate, keys],
    },
  };
}

/** For how many steps somebody has been juice, or 0. */
export function readFlatSteps({ ride }: Pawn): number {
  return ride?.gauges.length === 0 ? (ride.marks[0] ?? 0) : 0;
}

function writeFlatSteps(pawn: Pawn, steps: number): Pawn {
  return { ...pawn, ride: { gauges: [], marks: [steps] } };
}

/** Whether a plate is so low that nobody gets past it. */
export function isLow({ phase, phaseSteps }: Press): boolean {
  const { biteStep, clearStep } = juicePress;
  if (phase === "FALLING") return phaseSteps >= biteStep;
  return phase === "DOWN" || (phase === "RISING" && phaseSteps < clearStep);
}

/** The best guess what somebody does next: the same as just now. */
export function guessInput(pawn: Pawn): Input {
  if (pawn.ride && pawn.ride.gauges.length > 0) {
    return { ...unpackKeys(readPress(pawn).keys), jump: false, shove: false };
  }
  if (pawn.staggerSteps > 0) return idle;
  const { velocityX, velocityZ } = pawn;
  return { ...idle, x: velocityX / walkSpeed, z: velocityZ / walkSpeed };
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
        keys: packKeys(idle),
      });
    }
    const share = (position - pressCount + 0.5) / runnerCount - 0.5;
    const pawn = createPawn(share * 1.3 * halfWidth, 1);
    return writeFlatSteps(pawn, 0);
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
    const states = presses.map(readPress);
    const moved = [...presses, ...runners];
    return moved.map((pawn, position) => {
      const before = pawns[position];
      if (position < pressCount || !before) return pawn;
      const press = findPressBelow(before.x, figureCount);
      const state = states[press];
      const flatSteps = readFlatSteps(before);
      const isFlat = flatSteps > 0 && flatSteps < juicePress.flatSteps;
      const next = writeFlatSteps(pawn, isFlat ? flatSteps + 1 : 0);
      if (isFlat || !state) return next;
      const met = meetPlate(next, state, findHoles(moved, readPlates(), press));
      const neighbor = states[1 - press];
      if (!neighbor || !isLow(neighbor)) return met;
      return stayOut(met, press === 0 ? -1 : 1);
    });
  };
}

/** What a plate does to somebody who stands below it. */
function meetPlate(pawn: Pawn, press: Press, holes: readonly Spot[]): Pawn {
  const { safeRadius, biteStep, flatSteps } = juicePress;
  const { phase, phaseSteps } = press;
  const isFalling = phase === "FALLING" && phaseSteps > 0;
  const isBiting = phase === "FALLING" && phaseSteps === biteStep;
  if (!isFalling && !isLow(press)) return pawn;
  const hole = findNearestHole(pawn, holes);
  const isSafe = hole && findWayToHole(pawn, [hole]) <= safeRadius;
  // Once it is decided, whoever is left lives, even if others push them.
  if (hole && (isSafe || (isLow(press) && !isBiting))) {
    return drawIn(pawn, hole, isLow(press) ? 0.3 : 0.06);
  }
  if (!isBiting) return pawn;
  return {
    ...writeFlatSteps(pawn, 1),
    velocityX: 0,
    velocityZ: 0,
    staggerSteps: flatSteps,
  };
}

function findNearestHole(pawn: Pawn, holes: readonly Spot[]): Spot | undefined {
  return holes.toSorted(
    (one, other) => findWayToHole(pawn, [one]) - findWayToHole(pawn, [other]),
  )[0];
}

/**
 * Has the last word about where everybody is shown. Pages let others glide to
 * where they really are, and nobody must glide through steel.
 */
export function arrangeAtPresses(
  pawns: readonly Pawn[],
  plates: readonly (readonly Plate[])[],
): readonly Pawn[] {
  const { length: figureCount } = pawns;
  const pressCount = countPresses(figureCount);
  return pawns.map((pawn, position) => {
    if (position < pressCount || readFlatSteps(pawn) > 0) return pawn;
    const press = findPressBelow(pawn.x, figureCount);
    const operator = pawns[press];
    if (!operator || !isLow(readPress(operator))) return pawn;
    const hole = findNearestHole(pawn, findHoles(pawns, plates, press));
    return hole ? drawIn(pawn, hole, Infinity) : pawn;
  });
}

/** Nobody walks into the side of the plate next door. */
function stayOut(pawn: Pawn, side: number): Pawn {
  const inside = pawn.x * side;
  if (inside >= bodyRadius) return pawn;
  return { ...pawn, x: round(side * Math.min(bodyRadius, inside + 0.3)) };
}

/** Everybody pulls in their belly, until all of them is inside of the hole. */
function drawIn(pawn: Pawn, hole: Spot, most: number): Pawn {
  const { snugRadius } = juicePress;
  const distance = findWayToHole(pawn, [hole]);
  if (distance <= snugRadius) return pawn;
  const next = Math.max(snugRadius - 0.002, distance - most);
  const share = next / distance;
  return {
    ...pawn,
    x: round(hole.x + (pawn.x - hole.x) * share),
    z: round(hole.z + (pawn.z - hole.z) * share),
  };
}

function operate(pawn: Pawn, input: Input, plateCount: number): Pawn {
  const press = readPress(pawn);
  const { fallSteps, downSteps, riseSteps, readySteps } = juicePress;
  const keys = packKeys(input);
  const before = unpackKeys(press.keys);
  const isPressed =
    (input.jump || input.shove) && !(before.jump || before.shove);
  const phaseSteps = press.phaseSteps + 1;
  const stopped = { velocityX: 0, velocityZ: 0 };
  const enter = (phase: PressPhase, plate = press.plate) =>
    writePress(pawn, {
      ...press,
      ...stopped,
      keys,
      phase,
      plate,
      phaseSteps: 0,
    });
  const stay = (motion: Partial<Press> = stopped) =>
    writePress(pawn, { ...press, ...motion, keys, phaseSteps });
  switch (press.phase) {
    case "FALLING":
      return phaseSteps >= fallSteps ? enter("DOWN") : stay();
    case "DOWN":
      return phaseSteps >= downSteps ? enter("RISING") : stay();
    case "RISING":
      // Only up there, where nobody stands in its holes, it is replaced.
      return phaseSteps >= riseSteps ? enter("UP", press.plate + 1) : stay();
    case "UP": {
      // Nothing is left to drop.
      if (press.plate >= plateCount) return stay();
      if (isPressed && phaseSteps > readySteps) return enter("FALLING");
      return stay(steer(press, input));
    }
  }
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
  const { holeDistance, holeRadius, margin, reach, halfDepth } = juicePress;
  const mostX = findHalfWidth(figureCount) - reach.x - holeRadius - margin;
  const mostZ = halfDepth - reach.z - holeRadius - margin;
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
    juice: 0,
  };
  const move = createJuicePressMove(figureCount, () => details.plates);
  let isOver = false;

  /** How many of all plates are gone, from 0 to 1. */
  function findUsedShare(pawns: readonly Pawn[]): number {
    const used = pawns
      .slice(0, pressCount)
      .reduce((sum, pawn) => sum + readPress(pawn).plate, 0);
    return used / (pressCount * plateCount);
  }

  return {
    pawns: createJuicePressPawns(figureCount),
    get details() {
      return details;
    },
    step(pawns, inputs, step) {
      const moved = move(pawns, inputs, step);
      if (isOver) return moved;
      const hits = moved.filter((pawn) => readFlatSteps(pawn) === 1).length;
      if (hits > 0) details = { ...details, juice: details.juice + hits };
      const presses = moved.slice(0, pressCount).map(readPress);
      presses.forEach(({ phase, phaseSteps, plate }, press) => {
        const isNew = phase === "UP" && phaseSteps === 0 && plate < plateCount;
        if (!isNew) return;
        const used = findUsedShare(moved);
        const holeCount = countHoles(details.juice - goal * used);
        const next = drawPlate(random, holeCount, figureCount);
        const plates = details.plates.map((known, at) =>
          at === press ? [...known, next] : known,
        );
        details = { ...details, plates };
      });
      isOver =
        details.juice >= goal ||
        step >= juicePress.duration ||
        presses.every(({ plate }) => plate >= plateCount);
      return moved;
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
