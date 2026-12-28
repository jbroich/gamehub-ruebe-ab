import {
  countGuards,
  findBeams,
  findYard,
  floodlight,
  type FloodlightDetails,
  isDazed,
  isGuard,
  readBeam,
  readThief,
  type Spot,
  type Yard,
} from "../../shared/minigames/floodlight.ts";
import { idle, type Input, type Pawn } from "../../shared/movement.ts";
import type { Autopilot } from "../room.ts";
import { BotMemory } from "./bot-memory.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";
import { WayFinder } from "./way-finder.ts";

/** Plays Flutlicht, on both sides. Sees nothing but what everybody sees. */
export function createFloodlightBot(
  readDetails: () => FloodlightDetails,
  options: BotOptions,
): Autopilot {
  const { figureCount } = readDetails();
  const yard = findYard(figureCount);
  return isGuard(options.position, figureCount)
    ? createGuard(yard, figureCount, options)
    : createThief(yard, options);
}

const distanceOf = (one: Spot, other: Spot) =>
  Math.hypot(one.x - other.x, one.z - other.z);

interface GuardWeaknesses {
  /** In steps, how old everything is that it sees. */
  reaction: number;
  /** In seconds, how far it thinks ahead. */
  foresight: number;
  /** In meters, by how much it misses. */
  blur: number;
}

const guardWeaknesses: Record<BotStrength, GuardWeaknesses> = {
  WEAK: { reaction: 14, foresight: 0.2, blur: 1 },
  AVERAGE: { reaction: 11, foresight: 0.45, blur: 0.6 },
  STRONG: { reaction: 7, foresight: 0.6, blur: 0.3 },
};

function createGuard(
  yard: Yard,
  figureCount: number,
  { position, strength, random }: BotOptions,
): Autopilot {
  const { reaction, foresight, blur } = guardWeaknesses[strength];
  const guardCount = countGuards(figureCount);
  const memory = new BotMemory(reaction);
  let victim: number | undefined;
  let staysUntil = 0;
  let error: Spot = { x: 0, z: 0 };

  return (pawns, step) => {
    const seen = memory.look(pawns);
    const own = pawns[position];
    if (!own) return idle;
    const beam = readBeam(own);
    if (step >= staysUntil || !isWorthIt(seen, victim)) {
      victim = chooseVictim(seen, beam);
      staysUntil = step + 25 + 30 * random();
      error = {
        x: blur * (random() + random() - 1),
        z: blur * (random() + random() - 1),
      };
    }
    const thief = victim === undefined ? undefined : seen[victim];
    // If nobody is there, it waits in the middle.
    if (!thief) return steerTo(beam, { x: 0, z: -1.5 }, 0.8);
    const goal = {
      x: thief.x + thief.velocityX * foresight + error.x,
      z: thief.z + thief.velocityZ * foresight + error.z,
    };
    return steerTo(beam, goal, 0.3);
  };

  function isWorthIt(pawns: readonly Pawn[], thief?: number): boolean {
    const pawn = thief === undefined ? undefined : pawns[thief];
    if (!pawn) return false;
    return pawn.z < yard.safeZ - 0.4 && readThief(pawn).caughtSteps === 0;
  }

  function chooseVictim(pawns: readonly Pawn[], beam: Spot) {
    const others = findBeams(pawns).filter((_, at) => at !== position);
    let [best, bestCost]: [number | undefined, number] = [undefined, Infinity];
    pawns.forEach((pawn, thief) => {
      if (thief < guardCount || !isWorthIt(pawns, thief)) return;
      // Whoever carries something is worth a longer way.
      const isLoaded = readThief(pawn).hasLoot;
      const isTaken = others.some((other) => distanceOf(other, pawn) < 2.5);
      const cost =
        distanceOf(beam, pawn) - (isLoaded ? 2.5 : 0) + (isTaken ? 4 : 0);
      if (cost < bestCost) [best, bestCost] = [thief, cost];
    });
    return best;
  }
}

function steerTo(from: Spot, to: Spot, tolerance: number): Input {
  const [x, z] = [to.x - from.x, to.z - from.z];
  if (Math.hypot(x, z) < tolerance) return idle;
  return { ...idle, ...findKeys(x, z) };
}

/** Only the eight directions that a keyboard has. */
function findKeys(x: number, z: number): Pick<Input, "x" | "z"> {
  const angle = Math.round(Math.atan2(z, x) / (Math.PI / 4)) * (Math.PI / 4);
  return { x: Math.round(Math.cos(angle)), z: Math.round(Math.sin(angle)) };
}

interface ThiefWeaknesses {
  reaction: number;
  /** In meters, how much air it wants between itself and a light. */
  respect: number;
}

const thiefWeaknesses: Record<BotStrength, ThiefWeaknesses> = {
  WEAK: { reaction: 15, respect: 0 },
  AVERAGE: { reaction: 11, respect: 0.2 },
  STRONG: { reaction: 7, respect: 0.45 },
};

function createThief(
  yard: Yard,
  { position, strength, random }: BotOptions,
): Autopilot {
  const { reaction, respect } = thiefWeaknesses[strength];
  const { halfWidth, backZ, frontZ, safeZ, piles, containers } = yard;
  const middle = (backZ + frontZ) / 2;
  const memory = new BotMemory(reaction);
  // It only knows yards whose middle is at 0.
  const ways = new WayFinder(
    { halfWidth, halfDepth: (frontZ - backZ) / 2 },
    containers.map((one) => ({ ...one, z: one.z - middle })),
  );
  let pile = Math.floor(random() * piles.length);
  let hadLoot = false;
  let input: Input = idle;
  let looksAt = 0;

  return (pawns, step) => {
    const seen = memory.look(pawns);
    const pawn = pawns[position];
    if (!pawn || step < looksAt) return input;
    looksAt = step + 2 + 3 * random();
    const thief = readThief(pawn);
    if (isDazed(thief)) return (input = idle);
    const beams = findBeams(seen);
    if (thief.hasLoot !== hadLoot) {
      hadLoot = thief.hasLoot;
      if (!hadLoot) pile = choosePile(pawn, beams);
    }
    const goal = thief.hasLoot
      ? { x: pawn.x, z: safeZ + 0.5 }
      : (piles[pile] ?? { x: 0, z: backZ });
    const direction = ways.directionTo(
      { x: goal.x, z: Math.max(backZ + 0.7, goal.z) - middle },
      { x: pawn.x, z: pawn.z - middle },
    );
    // At the pile, it stands still until the crate comes loose.
    const isLifting = thief.liftSteps > 4;
    const [wayX, wayZ] = isLifting
      ? [0, 0]
      : [direction?.x ?? 0, direction?.z ?? 0];
    const near = beams.find(
      (beam) =>
        distanceOf(beam, pawn) < floodlight.light.radius + respect + 0.4,
    );
    if (!near || thief.caughtSteps > 0) {
      const isStanding = wayX === 0 && wayZ === 0;
      return (input = isStanding ? idle : { ...idle, ...findKeys(wayX, wayZ) });
    }
    // Out of the light, but rather forwards than back.
    const distance = Math.max(0.1, distanceOf(near, pawn));
    const away = {
      x: (pawn.x - near.x) / distance,
      z: (pawn.z - near.z) / distance,
    };
    // Almost done, and no light yet: nobody lets go of it then.
    if (isLifting && thief.litSteps === 0) return (input = idle);
    return (input = {
      ...idle,
      ...findKeys(away.x * 1.2 + wayX, away.z * 1.2 + wayZ),
    });
  };

  /** Close to it, and far away from every light. */
  function choosePile(pawn: Pawn, beams: readonly Spot[]): number {
    const costs = piles.map((one) => {
      const nearest = Math.min(...beams.map((beam) => distanceOf(beam, one)));
      return distanceOf(pawn, one) - nearest * 0.8 + 2 * random();
    });
    return costs.indexOf(Math.min(...costs));
  }
}
