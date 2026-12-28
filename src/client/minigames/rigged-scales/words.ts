import {
  countHeld,
  distort,
  findError,
  findRound,
  findWeight,
  isRevealed,
  readPointer,
  type RiggedScalesDetails,
  type ScalesRound,
} from "../../../shared/minigames/rigged-scales.ts";
import type { Moment } from "../moment.ts";

/** With the sign that belongs to numbers, not a hyphen. */
export function formatGrams(grams: number): string {
  return `${grams < 0 ? "\u2212" : ""}${Math.abs(Math.round(grams))} g`;
}

/** The round that is on, or the first one as long as nothing has begun. */
export function readRound(
  { rounds }: RiggedScalesDetails,
  step: number,
): ScalesRound | undefined {
  return findRound(rounds, step) ?? rounds[0];
}

/** What is wrong with the scales, and when to let go because of that. */
export function describeFault({ fault, target }: ScalesRound): string {
  const stop = formatGrams(distort(target, fault));
  switch (fault.kind) {
    case "NONE":
      return "Die Waage ist ehrlich. Noch.";
    case "STONE":
      return `Der Stein wiegt mit: erst bei ${stop} loslassen!`;
    case "BALLOON":
      return `Der Ballon zieht hoch: schon bei ${stop} loslassen!`;
  }
}

/** The number above everybody: what their scale shows, and then the truth. */
export function describeTag(
  details: RiggedScalesDetails,
  position: number,
  { phase, pawns, step, seenStep }: Moment,
): string {
  if (phase !== "PLAYING") return "";
  const round = readRound(details, step);
  const pawn = pawns[position];
  if (!round || !pawn) return "";
  if (!isRevealed(round, seenStep)) {
    return countHeld(pawn) > 0 ? formatGrams(readPointer(pawn, round)) : "";
  }
  const weight = findWeight(pawn, round);
  return weight === undefined ? "verkippt" : formatGrams(weight);
}

export function describeError(
  weight: number | undefined,
  target: number,
): string {
  if (weight === undefined) return "verkippt";
  if (weight === 0) return "leer";
  const difference = weight - target;
  if (difference === 0) return "aufs Gramm";
  return `${formatGrams(Math.abs(difference))} zu ${difference > 0 ? "viel" : "wenig"}`;
}

export interface Line {
  readonly position: number;
  readonly weight?: number;
  readonly isWinner: boolean;
}

/** What everybody really had, the best one first. */
export function sortResults(
  { rounds, results }: RiggedScalesDetails,
  round: ScalesRound,
): Line[] {
  const result = results[rounds.indexOf(round)];
  if (!result) return [];
  const { weights, winners } = result;
  const errorOf = (position: number) =>
    findError(weights[position], round.target);
  return [...weights.keys()]
    .toSorted((one, other) => {
      const [better, worse] = [errorOf(one), errorOf(other)];
      return better === worse ? one - other : better - worse;
    })
    .map((position) => {
      const weight = weights[position];
      const isWinner = winners.includes(position);
      return { position, isWinner, ...(weight !== undefined && { weight }) };
    });
}
