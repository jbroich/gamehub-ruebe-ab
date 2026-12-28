import {
  beats,
  findBeat,
  smugglerBoat,
  type Canal,
} from "../../shared/minigames/smuggler-boat.ts";
import { idle } from "../../shared/movement.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a bot human. */
interface Weaknesses {
  /** So far beside the beat it usually is, in steps. */
  readonly sloppiness: number;
  /** How often it dreams and pulls no oar at all. */
  readonly absence: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: { sloppiness: 6.5, absence: 0.14 },
  AVERAGE: { sloppiness: 4.4, absence: 0.07 },
  STRONG: { sloppiness: 2.8, absence: 0.03 },
};
/** So long it holds the key. */
const holdSteps = 5;

/** Listens to the beat, more or less. */
export function createSmugglerBoatBot(
  _: Canal,
  { strength, random }: BotOptions,
): Autopilot {
  const { sloppiness, absence } = weaknesses[strength];
  /** When it pulls for each beat, once it has thought about that. */
  let planned = -1;
  let pullsAt = Infinity;

  return (_pawns, step) => {
    // Early enough for whoever is much too early.
    const beat = findBeat(step + smugglerBoat.beat.fastest / 2 - 1);
    const isBusy = pullsAt < Infinity && step < pullsAt + holdSteps;
    if (beat > planned && !isBusy) plan(beat, step);
    return { ...idle, jump: step >= pullsAt && step < pullsAt + holdSteps };
  };

  function plan(beat: number, step: number): void {
    planned = beat;
    // The sum of some random numbers is close to the middle most of the time.
    const error = (random() + random() + random() - 1.5) * 2 * sloppiness;
    const goal = Math.round((beats[beat] ?? 0) + 0.5 + error);
    pullsAt = random() < absence ? Infinity : Math.max(step, goal);
  }
}
