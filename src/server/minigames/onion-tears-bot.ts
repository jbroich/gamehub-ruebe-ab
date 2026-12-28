import {
  countTissues,
  factorOf,
  type Grip,
  onionTears,
  type OnionTearsDetails,
  type OnionTearsPrivateDetails,
  type Stage,
} from "../../shared/minigames/onion-tears.ts";
import { idle } from "../../shared/movement.ts";
import { drawInteger } from "../../shared/random.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";
import type { Observation } from "./observation.ts";

/** What kind of nerves somebody has. */
interface Nerves {
  /** How many steps somebody is too early or too late for the knife, at most. */
  readonly timing: number;
  /** How often somebody even tries to be in time. */
  readonly effort: number;
  /** How far off the feeling for a good moment is, as a chance. */
  readonly doubt: number;
}

const nerves: Record<BotStrength, Nerves> = {
  WEAK: { timing: 8, effort: 0.6, doubt: 0.35 },
  AVERAGE: { timing: 5.5, effort: 0.85, doubt: 0.18 },
  STRONG: { timing: 4.5, effort: 0.95, doubt: 0.06 },
};

/** How likely somebody who looks like this is done after the next slice. */
const chanceByFace: Readonly<Record<Stage, number>> = {
  0: 0.12,
  1: 0.12,
  2: 0.25,
  3: 0.45,
};
/** After every slice, it takes a moment to make up one's mind. */
const shortestThought = 5;
const longestThought = 10;

/**
 * Presses in time with the knife, as far as it can, and weighs the next slice
 * against the tissue it costs to give up. How bad it is for the other one, it
 * only guesses from the face.
 */
export function createOnionTearsBot(
  observe: () => Observation<OnionTearsDetails, OnionTearsPrivateDetails>,
  { position, strength, random }: BotOptions,
): Autopilot {
  const { timing, effort, doubt } = nerves[strength];
  /** The slice it prepares for. */
  let nextCut = -1;
  let pressAt = Infinity;
  let givesUpAt = Infinity;

  function prepare(
    { cuts, faces, log }: OnionTearsDetails,
    { burn }: OnionTearsPrivateDetails,
    step: number,
  ): void {
    nextCut = cuts.at(-1) ?? 0;
    const thought = drawInteger(random, shortestThought, longestThought);
    const isTrying = random() < effort;
    // The sum of two numbers is rarely far off.
    const error = Math.round(timing * (random() + random() - 1));
    pressAt = isTrying ? nextCut + error : Infinity;
    const doubts = doubt * (random() + random() - 1);
    const tissues = countTissues(log)[position === 0 ? 0 : 1];
    const isLastTissue = tissues <= onionTears.closedCost;
    // Before the first slice, and with the last tissue, nobody gives up.
    const mayGiveUp = cuts.length > 1 && !isLastTissue;
    const face = position === 0 ? faces[1] : faces[0];
    const chance = chanceByFace[face];
    // Crying costs twice as much, and the other one may be done first.
    const bearable = (2 * chance) / (1 + 2 * chance);
    const grip = isTrying ? "CLEAN" : "NONE";
    const crying = findCryingChance(burn, cuts.length, grip);
    const isTooMuch = crying + doubts > bearable && crying > 0;
    givesUpAt = mayGiveUp && isTooMuch ? step + thought : Infinity;
  }

  return (_, step) => {
    const { details, privateDetails } = observe();
    if (step < details.opensAt) return idle;
    if (details.cuts.at(-1) !== nextCut) prepare(details, privateDetails, step);
    if (step >= givesUpAt) return { ...idle, jump: true };
    const isPressing = step >= pressAt && step < pressAt + 3;
    return isPressing ? { ...idle, z: 1 } : idle;
  };
}

/**
 * How likely the next slice is one too many.
 * @param number Which slice of the onion it is, beginning with 1.
 */
export function findCryingChance(
  burn: number,
  number: number,
  grip: Grip,
): number {
  const { least, most } = onionTears.burn;
  const sharpness = onionTears.sharper * (number - 1);
  const missing = (1 - burn) / factorOf(grip) - sharpness;
  return Math.min(1, Math.max(0, (most - missing) / (most - least)));
}
