import { findSide } from "../../shared/minigames/tray-pilot.ts";
import { readTray, type TrayRun } from "../../shared/minigames/tray-ride.ts";
import { idle, type Pawn } from "../../shared/movement.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a bot human. */
interface Weaknesses {
  /** So many meters before something, it begins to think about it. */
  readonly sight: number;
  /** So many steps pass until it does something about what it sees. */
  readonly reaction: number;
  /** The share of things it does not notice in time. */
  readonly overlooked: number;
  /** How far it misjudges where it has to go, in meters. */
  readonly error: number;
  /** For so many steps, it does not think again about its keys. */
  readonly pause: number;
  /** How likely it rams somebody who is beside it, in every step. */
  readonly aggression: number;
  /** How likely it begins to turn, in every step in which it still rises. */
  readonly daring: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: {
    sight: 11.5,
    reaction: 8,
    overlooked: 0.32,
    error: 1.1,
    pause: 7,
    aggression: 0.008,
    daring: 0.03,
  },
  AVERAGE: {
    sight: 13,
    reaction: 6,
    overlooked: 0.22,
    error: 0.8,
    pause: 7,
    aggression: 0.014,
    daring: 0.07,
  },
  STRONG: {
    sight: 14.5,
    reaction: 5,
    overlooked: 0.09,
    error: 0.5,
    pause: 5,
    aggression: 0.022,
    daring: 0.13,
  },
};

/** Steers a tray with nothing but the keys a player has. */
export function createTrayRideBot(
  run: TrayRun,
  { position, strength, random }: BotOptions,
): Autopilot {
  const weakness = weaknesses[strength];
  /** What it saw, because nobody reacts at once. */
  const memory: (readonly Pawn[])[] = [];
  /** How wrong it is about each of them, or undefined if it overlooks it. */
  const errors = new Map<number, number | undefined>();
  let side = 0;
  let thinksAt = 0;
  let ramsUntil = 0;

  function errorFor(way: number): number | undefined {
    if (!errors.has(way)) {
      const isOverlooked = random() < weakness.overlooked;
      const error = weakness.error * (random() + random() + random() - 1.5);
      errors.set(way, isOverlooked ? undefined : error);
    }
    return errors.get(way);
  }

  return (pawns, step) => {
    memory.push(pawns);
    if (memory.length > weakness.reaction) memory.shift();
    const seen = memory[0] ?? pawns;
    const [me, now] = [seen[position], pawns[position]];
    if (!me || !now || readTray(now).place > 0) return idle;
    if (step < ramsUntil) return { ...idle, x: side, jump: true };
    if (now.velocityY > 0 && random() < weakness.daring) {
      return { ...idle, x: side, jump: true };
    }
    if (now.staggerSteps === 0 && random() < weakness.aggression) {
      const prey = seen.find(
        (other, index) => index !== position && isPrey(me, other),
      );
      if (prey) {
        side = Math.sign(prey.x - me.x) || 1;
        ramsUntil = step + 3;
        return { ...idle, x: side, jump: true };
      }
    }
    if (step >= thinksAt) {
      thinksAt = step + weakness.pause;
      side = findSide(run, me, step, {
        sight: weakness.sight,
        late: Math.min(step, weakness.reaction),
        errorFor,
      });
    }
    return { ...idle, x: side };
  };
}

function isPrey(me: Pawn, other: Pawn): boolean {
  const [x, z] = [Math.abs(other.x - me.x), Math.abs(other.z - me.z)];
  return x < 2.2 && x > 0.4 && z < 1 && other.staggerSteps === 0;
}
