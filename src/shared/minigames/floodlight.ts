// Flutlicht: a yard full of truffles, and a light for every guard. The thieves
// carry the truffles to the cart, and whoever stays in a light for too long is
// caught and loses them. A light is hardly faster than whoever runs, and it
// turns slowly, so guards have to guess where somebody wants to go. Whoever gets their number first wins.
//
// What everybody sees
//
// The light has to be where it hurts. So this game is shown like one with
// vehicles: lights and figures at the same moment, that of the own pawn, with a
// guess what the others do. Everything that happens to a thief is part of their
// pawn, so every page knows it at once.

import {
  createPawn,
  idle,
  movePawns,
  round,
  stepsPerSecond,
  walkSpeed,
  type Arena,
  type Input,
  type MovePawns,
  type Obstacle,
  type Pawn,
} from "../movement.ts";
import { packKeys, unpackKeys } from "../vehicle.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";
import { countSmallerTeam } from "./teams.ts";

/** Every number of the rules. Meters, seconds and steps. */
export const floodlight = {
  duration: 40 * stepsPerSecond,
  /** With one guard and with two of them. */
  halfWidths: { one: 6.4, two: 8 },
  /** From the wall at the back to where the street begins. */
  backZs: { one: -4.2, two: -5.2 },
  frontZs: { one: 3.4, two: 3.9 },
  /** So wide is the street. Whoever brings something there has made it. */
  streetDepth: 1.1,
  /** Things that stand around, and so far apart that nobody gets stuck. */
  containers: { halfWidth: 0.85, halfDepth: 0.6, height: 1.45 },
  /** How close somebody has to get to a pile. */
  lootReach: 1.25,
  /** So many steps, it takes to lift a crate from there. */
  liftSteps: 26,
  light: { radius: 1.6, speed: 5.4, acceleration: 20 },
  /** So many steps in the light are too many. The ring shows how many it were. */
  catchSteps: 14,
  /** So long, nobody who was caught can do anything, */
  dazedSteps: 45,
  /** and so long after that, no light matters to them. */
  graceSteps: 36,
  goals: {
    one: { stolen: 14, caught: 13 },
    two: { stolen: 18, caught: 18 },
  },
} as const;

export interface FloodlightDetails {
  figureCount: number;
  /** How many crates are on the cart. */
  stolen: number;
  /** How often somebody was caught. */
  caught: number;
}

export interface Spot {
  readonly x: number;
  readonly z: number;
}

/** Everything that depends on how many play. */
export interface Yard {
  readonly halfWidth: number;
  readonly backZ: number;
  readonly frontZ: number;
  /** From here on, loot is safe, and no light gets there. */
  readonly safeZ: number;
  readonly containers: readonly Obstacle[];
  /** In front of the wall. There is always more where that came from. */
  readonly piles: readonly Spot[];
  readonly goals: { readonly stolen: number; readonly caught: number };
}

export function countGuards(figureCount: number): number {
  return countSmallerTeam(figureCount);
}

export function isGuard(position: number, figureCount: number): boolean {
  return position < countGuards(figureCount);
}

export function findYard(figureCount: number): Yard {
  const size = countGuards(figureCount) > 1 ? "two" : "one";
  const { halfWidths, backZs, frontZs, streetDepth, goals } = floodlight;
  const { halfWidth, halfDepth, height } = floodlight.containers;
  const places: readonly Spot[] =
    size === "one"
      ? [
          { x: -3.4, z: 0.1 },
          { x: 0.2, z: -1 },
          { x: 3.6, z: 0.3 },
        ]
      : [
          { x: -5.2, z: 0.4 },
          { x: -1.8, z: -1.3 },
          { x: 1.8, z: 0.7 },
          { x: 5.3, z: -0.9 },
        ];
  const pileXs = size === "one" ? [-4.4, 0, 4.4] : [-6, -2, 2, 6];
  return {
    halfWidth: halfWidths[size],
    backZ: backZs[size],
    frontZ: frontZs[size],
    safeZ: frontZs[size] - streetDepth,
    containers: places.map((place) => ({
      ...place,
      halfWidth,
      halfDepth,
      height,
    })),
    piles: pileXs.map((x) => ({ x, z: backZs[size] + 0.7 })),
    goals: goals[size],
  };
}

export interface Beam extends Spot {
  readonly velocityX: number;
  readonly velocityZ: number;
}

export function readBeam({ ride }: Pawn): Beam {
  const [x = 0, z = 0, velocityX = 0, velocityZ = 0] = ride?.gauges ?? [];
  return { x, z, velocityX, velocityZ };
}

function writeBeam(pawn: Pawn, beam: Beam, input: Input): Pawn {
  const { x, z, velocityX, velocityZ } = beam;
  return {
    ...pawn,
    ride: {
      gauges: [x, z, velocityX, velocityZ].map(round),
      marks: [packKeys(input)],
    },
  };
}

/** The lights of all guards. */
export function findBeams(pawns: readonly Pawn[]): Beam[] {
  return pawns.slice(0, countGuards(pawns.length)).map(readBeam);
}

/** What has happened to a thief. */
export interface Thief {
  readonly hasLoot: boolean;
  /** For how many steps they have been in the light. */
  readonly litSteps: number;
  /** For how many steps they have been caught. 0 for whoever is not. */
  readonly caughtSteps: number;
  /** For how many steps they have been lifting a crate. */
  readonly liftSteps: number;
}

export function readThief({ ride }: Pawn): Thief {
  const [hasLoot = 0, litSteps = 0, caughtSteps = 0] = ride?.marks ?? [];
  const [liftSteps = 0] = ride?.marks.slice(3) ?? [];
  return { hasLoot: hasLoot === 1, litSteps, caughtSteps, liftSteps };
}

const nobody: Thief = {
  hasLoot: false,
  litSteps: 0,
  caughtSteps: 0,
  liftSteps: 0,
};

function writeThief(pawn: Pawn, thief: Thief): Pawn {
  const { hasLoot, litSteps, caughtSteps, liftSteps } = thief;
  const marks = [hasLoot ? 1 : 0, litSteps, caughtSteps, liftSteps];
  return { ...pawn, ride: { gauges: [], marks } };
}

/** Whether somebody sits in the dark on the ground and sees stars. */
export function isDazed({ caughtSteps }: Thief): boolean {
  return caughtSteps > 0 && caughtSteps <= floodlight.dazedSteps;
}

export function isLit(place: Spot, beams: readonly Spot[]): boolean {
  const { radius } = floodlight.light;
  return beams.some(
    ({ x, z }) => (place.x - x) ** 2 + (place.z - z) ** 2 < radius ** 2,
  );
}

/** The best guess what somebody does next: the same as just now. */
export function guessInput(pawn: Pawn): Input {
  if (pawn.ride && pawn.ride.gauges.length > 0) {
    return unpackKeys(pawn.ride.marks[0] ?? packKeys(idle));
  }
  if (pawn.staggerSteps > 0) return idle;
  const { velocityX, velocityZ } = pawn;
  return { ...idle, x: velocityX / walkSpeed, z: velocityZ / walkSpeed };
}

/** On the wall at the back, where everybody can see them. */
export const guardY = 1.9;

export function createFloodlightPawns(figureCount: number): Pawn[] {
  const { halfWidth, backZ, frontZ } = findYard(figureCount);
  const guardCount = countGuards(figureCount);
  const thiefCount = figureCount - guardCount;
  return Array.from({ length: figureCount }, (_, position) => {
    if (position < guardCount) {
      // Between the score in the middle and the time on the right.
      const x = guardCount === 1 ? 3.9 : position === 0 ? 3.4 : 5.6;
      const pawn = { ...createPawn(x, backZ - 0.8), y: guardY };
      const aside = guardCount === 1 ? 0 : position === 0 ? -3.4 : 3.4;
      const beam = { x: aside, z: -1.8, velocityX: 0, velocityZ: 0 };
      return writeBeam(pawn, beam, idle);
    }
    const place = (position - guardCount + 0.5) / thiefCount - 0.5;
    const pawn = createPawn(place * 1.4 * halfWidth, frontZ - 0.55);
    return writeThief({ ...pawn, facingZ: -1 }, nobody);
  });
}

/** Guards steer, thieves run. Pages run it as well. */
export function createFloodlightMove(figureCount: number): MovePawns {
  const guardCount = countGuards(figureCount);
  const yard = findYard(figureCount);
  const { halfWidth, backZ, frontZ, containers } = yard;
  const arena: Arena = {
    center: { x: 0, z: (backZ + frontZ) / 2 },
    halfWidth,
    halfDepth: (frontZ - backZ) / 2,
    edge: "WALL",
    obstacles: containers,
  };
  return (pawns, inputs) => {
    const guards = pawns
      .slice(0, guardCount)
      .map((pawn, position) => steer(pawn, inputs[position] ?? idle, yard));
    const thieves = movePawns(
      pawns.slice(guardCount),
      inputs.slice(guardCount).map(({ seenPawns, ...input }) => ({
        ...input,
        // Thieves only shove each other, so nobody else counts.
        ...(seenPawns && { seenPawns: seenPawns.slice(guardCount) }),
      })),
      arena,
      [...pawns.keys()].slice(guardCount),
    );
    const beams = guards.map(readBeam);
    return [
      ...guards,
      ...thieves.map((pawn, index) => {
        const before = pawns[guardCount + index];
        return before ? sneak(pawn, readThief(before), beams, yard) : pawn;
      }),
    ];
  };
}

function steer(pawn: Pawn, input: Input, yard: Yard): Pawn {
  const beam = readBeam(pawn);
  const { speed, acceleration, radius } = floodlight.light;
  const length = Math.sqrt(input.x * input.x + input.z * input.z);
  const scale = length > 0 ? speed / Math.max(1, length) : 0;
  const missingX = input.x * scale - beam.velocityX;
  const missingZ = input.z * scale - beam.velocityZ;
  const missing = Math.sqrt(missingX * missingX + missingZ * missingZ);
  const share =
    missing > 0 ? Math.min(1, acceleration / stepsPerSecond / missing) : 0;
  const velocityX = beam.velocityX + missingX * share;
  const velocityZ = beam.velocityZ + missingZ * share;
  const x = clamp(
    beam.x + velocityX / stepsPerSecond,
    -yard.halfWidth,
    yard.halfWidth,
  );
  const z = clamp(
    beam.z + velocityZ / stepsPerSecond,
    yard.backZ,
    // The street belongs to everybody, so no light gets there.
    yard.safeZ - radius,
  );
  const [aheadX, aheadZ] = [x - pawn.x, z - pawn.z];
  const distance = Math.max(0.001, Math.sqrt(aheadX ** 2 + aheadZ ** 2));
  const facing = {
    facingX: round(aheadX / distance),
    facingZ: round(aheadZ / distance),
  };
  return writeBeam(
    { ...pawn, ...facing },
    { x, z, velocityX, velocityZ },
    input,
  );
}

function clamp(value: number, least: number, most: number): number {
  return Math.min(most, Math.max(least, value));
}

/** Everything that can happen to a thief at this place. */
function sneak(
  pawn: Pawn,
  thief: Thief,
  beams: readonly Spot[],
  { safeZ, piles }: Yard,
): Pawn {
  const { dazedSteps, graceSteps, catchSteps, lootReach } = floodlight;
  const isOver = thief.caughtSteps >= dazedSteps + graceSteps;
  const caughtSteps =
    thief.caughtSteps === 0 || isOver ? 0 : thief.caughtSteps + 1;
  const next = { ...thief, caughtSteps };
  if (isDazed(next)) return writeThief(pawn, { ...next, litSteps: 0 });
  const isAtPile = piles.some(
    ({ x, z }) => (pawn.x - x) ** 2 + (pawn.z - z) ** 2 < lootReach ** 2,
  );
  const isLifting = isAtPile && !thief.hasLoot;
  const lifted = isLifting ? thief.liftSteps + 1 : 0;
  const isLoose = lifted >= floodlight.liftSteps;
  const hasLoot = (thief.hasLoot && pawn.z < safeZ) || isLoose;
  const liftSteps = isLoose ? 0 : lifted;
  const isInLight = caughtSteps === 0 && isLit(pawn, beams);
  // Whoever gets out of it in time is as good as new.
  const litSteps = isInLight ? thief.litSteps + 1 : 0;
  if (litSteps < catchSteps) {
    return writeThief(pawn, { hasLoot, litSteps, caughtSteps, liftSteps });
  }
  return {
    ...writeThief(pawn, { ...nobody, caughtSteps: 1 }),
    velocityX: 0,
    velocityZ: 0,
    staggerSteps: dazedSteps,
  };
}

export function createFloodlightRules({
  figureCount,
}: MinigameStart): MinigameRules & { readonly details: FloodlightDetails } {
  const guardCount = countGuards(figureCount);
  const { goals, safeZ } = findYard(figureCount);
  const move = createFloodlightMove(figureCount);
  let details: FloodlightDetails = { figureCount, stolen: 0, caught: 0 };
  let isOver = false;

  return {
    pawns: createFloodlightPawns(figureCount),
    get details() {
      return details;
    },
    step(pawns, inputs, step) {
      const moved = move(pawns, inputs, step);
      if (isOver) return moved;
      let { stolen, caught } = details;
      for (const [position, pawn] of moved.entries()) {
        const before = pawns[position];
        if (position < guardCount || !before) continue;
        const [now, old] = [readThief(pawn), readThief(before)];
        if (now.caughtSteps === 1) caught++;
        else if (old.hasLoot && !now.hasLoot && pawn.z >= safeZ) stolen++;
      }
      if (stolen !== details.stolen || caught !== details.caught) {
        details = { ...details, stolen, caught };
      }
      isOver =
        stolen >= goals.stolen ||
        caught >= goals.caught ||
        step >= floodlight.duration;
      return moved;
    },
    get isOver() {
      return isOver;
    },
    rank() {
      const everybody = Array.from({ length: figureCount }, (_, at) => at);
      const guards = everybody.slice(0, guardCount);
      const thieves = everybody.slice(guardCount);
      // If the time is up, whoever was closer to their number.
      const lead =
        details.stolen / goals.stolen - details.caught / goals.caught;
      if (lead === 0) return [everybody];
      return lead > 0 ? [thieves, guards] : [guards, thieves];
    },
  };
}
