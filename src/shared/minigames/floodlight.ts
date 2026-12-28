// Flutlicht: a yard full of truffles, a row of containers across it, and one gap
// more than there are lights. The guards steer one light at a time, and all
// others stay where they were left. Whoever stands in a light for too long is
// blinded, and the loot is gone. If the thieves carry enough of it over the front
// line in time, they win.
//
// How a slow connection stays fair
//
// Every page shows its own figure at once and all others in the past. So a thief
// is judged by the lights on their own screen, which `seenPawns` tells. A guard
// moves the lights without any delay, because they belong to the own pawn.

import {
  createPawn,
  idle,
  movePawns,
  round,
  stepsPerSecond,
  type Arena,
  type Input,
  type MovePawns,
  type Obstacle,
  type Pawn,
} from "../movement.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";
import { countSmallerTeam } from "./teams.ts";

/** Every number of the rules. Meters, seconds and steps. */
export const floodlight = {
  duration: 37 * stepsPerSecond,
  halfWidth: 6.6,
  /** From the wall at the back to where the street begins. */
  backZ: -4.4,
  frontZ: 3.4,
  /** Whoever brings something this far has made it. */
  safeZ: 2.5,
  containers: { z: -0.35, halfDepth: 0.62, height: 1.45 },
  /** With four gaps, and with five of them. */
  gapWidths: { four: 1.9, five: 1.66 },
  loot: { z: -3.6, places: [-4.2, 0, 4.2], reach: 0.95 },
  light: {
    radius: 1.3,
    speed: 6.2,
    acceleration: 30,
  },
  /** So many steps in the light are too many. */
  blindSteps: 13,
  /** How much of it is forgotten with every step in the dark. */
  recovery: 0.5,
  /** So long, nobody who was blinded can do anything, */
  dazedSteps: 80,
  /** and so long after that, the light does not matter to them. */
  graceSteps: 14,
  /** How many pieces the thieves need, three against one and four against two. */
  goals: { three: 6, four: 7 },
} as const;

/** What a page cannot see in a pawn. */
export interface Thief {
  readonly hasLoot: boolean;
  /** When they were blinded last. */
  readonly blindedAt?: number;
}

export type FloodlightNews =
  | { readonly step: number; readonly kind: "SAFE"; readonly position: number }
  | {
      readonly step: number;
      readonly kind: "BLINDED";
      readonly position: number;
      readonly hadLoot: boolean;
    };

export interface FloodlightDetails {
  figureCount: number;
  /** How many pieces are gone already. */
  stolen: number;
  /** By position. Nothing useful for the guards. */
  thieves: readonly Thief[];
  /** Only the latest ones. */
  news: readonly FloodlightNews[];
}

const rememberedNews = 6;

export interface Spot {
  readonly x: number;
  readonly z: number;
}

export function countGuards(figureCount: number): number {
  return countSmallerTeam(figureCount);
}

export function isGuard(position: number, figureCount: number): boolean {
  return position < countGuards(figureCount);
}

/** One guard has three of them, two have two each. */
export function countLights(figureCount: number): number {
  return countGuards(figureCount) > 1 ? 4 : 3;
}

export function findGoal(figureCount: number): number {
  const { three, four } = floodlight.goals;
  return countGuards(figureCount) > 1 ? four : three;
}

/** The middle of every gap, from left to right. */
export function findGaps(figureCount: number): number[] {
  const { width, block, count } = measureRow(figureCount);
  return Array.from(
    { length: count },
    (_, gap) =>
      -floodlight.halfWidth + block * (gap + 1) + width * gap + width / 2,
  );
}

/** What stands between the street and the truffles. */
export function findContainers(figureCount: number): Obstacle[] {
  const { width, block, count } = measureRow(figureCount);
  const { z, halfDepth, height } = floodlight.containers;
  return Array.from({ length: count + 1 }, (_, index) => ({
    x: -floodlight.halfWidth + (block + width) * index + block / 2,
    z,
    halfWidth: block / 2,
    halfDepth,
    height,
  }));
}

function measureRow(figureCount: number) {
  const count = countLights(figureCount) + 1;
  const { four, five } = floodlight.gapWidths;
  const width = count > 4 ? five : four;
  const block = (2 * floodlight.halfWidth - count * width) / (count + 1);
  return { width, block, count };
}

/** Where the lights of a guard are, and which one they steer. */
export interface Beams {
  readonly spots: readonly Spot[];
  readonly active: number;
  readonly velocityX: number;
  readonly velocityZ: number;
  /** Whether the key to switch is down. */
  readonly isSwitching: boolean;
}

export function readBeams({ ride }: Pawn): Beams {
  const { gauges = [], marks = [] } = ride ?? {};
  const [velocityX = 0, velocityZ = 0, ...places] = gauges;
  const [active = 0, isSwitching = 0] = marks;
  const spots = Array.from({ length: places.length / 2 }, (_, light) => ({
    x: places[2 * light] ?? 0,
    z: places[2 * light + 1] ?? 0,
  }));
  return {
    spots,
    active,
    velocityX,
    velocityZ,
    isSwitching: isSwitching === 1,
  };
}

function writeBeams(pawn: Pawn, beams: Beams): Pawn {
  const { spots, active, velocityX, velocityZ, isSwitching } = beams;
  const places = spots.flatMap(({ x, z }) => [x, z]);
  return {
    ...pawn,
    ride: {
      gauges: [velocityX, velocityZ, ...places].map(round),
      marks: [active, isSwitching ? 1 : 0],
    },
  };
}

/** All lights of all guards. */
export function findSpots(
  pawns: readonly Pawn[],
  figureCount: number,
): readonly Spot[] {
  return pawns
    .slice(0, countGuards(figureCount))
    .flatMap((pawn) => readBeams(pawn).spots);
}

/** How deep somebody is in a light: 1 in the middle, 0 at the edge or outside. */
export function findGlare(place: Spot, spots: readonly Spot[]): number {
  const { radius } = floodlight.light;
  const distances = spots.map(({ x, z }) => {
    const [aside, ahead] = [place.x - x, place.z - z];
    return Math.sqrt(aside * aside + ahead * ahead);
  });
  return Math.max(0, 1 - Math.min(Infinity, ...distances) / radius);
}

function isAtLoot({ x, z }: Spot): boolean {
  const { loot } = floodlight;
  return loot.places.some(
    (place) => (x - place) ** 2 + (z - loot.z) ** 2 < loot.reach ** 2,
  );
}

/** Above the wall at the back, where everybody can see them. */
export const guardPlace = { y: 1.9, z: -5.2 } as const;

export function createFloodlightPawns(figureCount: number): Pawn[] {
  const guardCount = countGuards(figureCount);
  const thiefCount = figureCount - guardCount;
  const gaps = findGaps(figureCount);
  return Array.from({ length: figureCount }, (_, position) => {
    if (position < guardCount) {
      // Next to a lamp, and never behind the title, the time or, alone, the news.
      const x = guardCount === 1 ? 3 : position === 0 ? 0 : 3.2;
      const own = countLights(figureCount) / guardCount;
      // In front of the first gaps from the left. The last one stays dark.
      const spots = Array.from({ length: own }, (_, light) => ({
        x: gaps[position * own + light] ?? 0,
        z: floodlight.containers.z,
      }));
      const pawn = { ...createPawn(x, guardPlace.z), y: guardPlace.y };
      return writeBeams(pawn, {
        spots,
        active: 0,
        velocityX: 0,
        velocityZ: 0,
        isSwitching: false,
      });
    }
    const place = (position - guardCount + 0.5) / thiefCount - 0.5;
    const pawn = createPawn(place * 8, floodlight.frontZ - 0.55);
    return { ...pawn, facingZ: -1 };
  });
}

/** Guards steer, thieves walk. Pages run it as well. */
export function createFloodlightMove(figureCount: number): MovePawns {
  const guardCount = countGuards(figureCount);
  const { halfWidth, backZ, frontZ } = floodlight;
  const arena: Arena = {
    center: { x: 0, z: (backZ + frontZ) / 2 },
    halfWidth,
    halfDepth: (frontZ - backZ) / 2,
    edge: "WALL",
    obstacles: findContainers(figureCount),
  };
  return (pawns, inputs) => [
    ...pawns
      .slice(0, guardCount)
      .map((pawn, position) => steer(pawn, inputs[position] ?? idle)),
    ...movePawns(
      pawns.slice(guardCount),
      inputs.slice(guardCount).map(({ seenPawns, ...input }) => ({
        ...input,
        // Thieves only shove each other, so nobody else counts.
        ...(seenPawns && { seenPawns: seenPawns.slice(guardCount) }),
      })),
      arena,
      [...pawns.keys()].slice(guardCount),
    ),
  ];
}

function steer(pawn: Pawn, input: Input): Pawn {
  const beams = readBeams(pawn);
  const { speed, acceleration } = floodlight.light;
  const isSwitching = input.jump || input.shove;
  let { active, velocityX, velocityZ } = beams;
  if (isSwitching && !beams.isSwitching) {
    active = (active + 1) % beams.spots.length;
    velocityX = velocityZ = 0;
  }
  const length = Math.sqrt(input.x * input.x + input.z * input.z);
  const scale = length > 0 ? speed / Math.max(1, length) : 0;
  const missingX = input.x * scale - velocityX;
  const missingZ = input.z * scale - velocityZ;
  const missing = Math.sqrt(missingX * missingX + missingZ * missingZ);
  if (missing > 0) {
    const share = Math.min(1, acceleration / stepsPerSecond / missing);
    velocityX += missingX * share;
    velocityZ += missingZ * share;
  }
  const { halfWidth, backZ, safeZ } = floodlight;
  const spots = beams.spots.map((spot, light) =>
    light === active
      ? {
          x: clamp(spot.x + velocityX / stepsPerSecond, halfWidth),
          // The street belongs to everybody, so no light gets there.
          z: Math.min(
            safeZ - floodlight.light.radius,
            Math.max(backZ, spot.z + velocityZ / stepsPerSecond),
          ),
        }
      : spot,
  );
  const goal = spots[active];
  const [aheadX, aheadZ] = [(goal?.x ?? 0) - pawn.x, (goal?.z ?? 0) - pawn.z];
  const distance = Math.max(0.001, Math.sqrt(aheadX ** 2 + aheadZ ** 2));
  return writeBeams(
    {
      ...pawn,
      facingX: round(aheadX / distance),
      facingZ: round(aheadZ / distance),
    },
    { spots, active, velocityX, velocityZ, isSwitching },
  );
}

const clamp = (value: number, most: number) =>
  Math.min(most, Math.max(-most, value));

export function createFloodlightRules({
  figureCount,
}: MinigameStart): MinigameRules & { readonly details: FloodlightDetails } {
  const guardCount = countGuards(figureCount);
  const goal = findGoal(figureCount);
  const move = createFloodlightMove(figureCount);
  const nobody: Thief = { hasLoot: false };
  /** For how many steps everybody has been in the light. Pages see it anyway. */
  const glares = Array.from({ length: figureCount }, () => 0);
  let details: FloodlightDetails = {
    figureCount,
    stolen: 0,
    thieves: Array.from({ length: figureCount }, () => nobody),
    news: [],
  };
  let isOver = false;

  function tell(news: FloodlightNews): void {
    details = {
      ...details,
      news: [...details.news, news].slice(-rememberedNews),
    };
  }

  /** What happens to a thief at this place. Returns whether they are blinded. */
  function visit(
    position: number,
    pawn: Pawn,
    spots: readonly Spot[],
    step: number,
  ): boolean {
    const thief = details.thieves[position] ?? nobody;
    const since = step - (thief.blindedAt ?? -Infinity);
    if (since <= floodlight.dazedSteps) return false;
    let { hasLoot } = thief;
    if (hasLoot && pawn.z >= floodlight.safeZ) {
      hasLoot = false;
      details = { ...details, stolen: details.stolen + 1 };
      tell({ step, kind: "SAFE", position });
    } else if (!hasLoot) {
      hasLoot = isAtLoot(pawn);
    }
    const isSafe = since <= floodlight.dazedSteps + floodlight.graceSteps;
    const isLit = !isSafe && findGlare(pawn, spots) > 0;
    const before = glares[position] ?? 0;
    const glare = isLit
      ? before + 1
      : Math.max(0, before - floodlight.recovery);
    const isBlinded = glare >= floodlight.blindSteps;
    glares[position] = isBlinded ? 0 : glare;
    let next: Thief = hasLoot === thief.hasLoot ? thief : { ...thief, hasLoot };
    if (isBlinded) {
      tell({ step, kind: "BLINDED", position, hadLoot: hasLoot });
      next = { hasLoot: false, blindedAt: step };
    }
    if (next !== thief) {
      const thieves = details.thieves.map((one, at) =>
        at === position ? next : one,
      );
      details = { ...details, thieves };
    }
    return isBlinded;
  }

  return {
    pawns: createFloodlightPawns(figureCount),
    get details() {
      return details;
    },
    step(pawns, inputs, step) {
      const moved = move(pawns, inputs, step);
      if (isOver) return moved;
      const next = moved.map((pawn, position) => {
        if (position < guardCount) return pawn;
        const seen = inputs[position]?.seenPawns ?? moved;
        const spots = findSpots(seen, figureCount);
        return visit(position, pawn, spots, step)
          ? { ...pawn, staggerSteps: floodlight.dazedSteps }
          : pawn;
      });
      isOver = details.stolen >= goal || step >= floodlight.duration;
      return next;
    },
    get isOver() {
      return isOver;
    },
    rank() {
      const everybody = Array.from({ length: figureCount }, (_, at) => at);
      const guards = everybody.slice(0, guardCount);
      const thieves = everybody.slice(guardCount);
      return details.stolen >= goal ? [thieves, guards] : [guards, thieves];
    },
  };
}
