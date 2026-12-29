import {
  countHeld,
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

/** Adds up what the scale has to show. The result is right below it. */
export function describeSum({ fault, target }: ScalesRound): string {
  const wanted = `Gesucht: ${formatGrams(target)}`;
  switch (fault.kind) {
    case "NONE":
      return wanted;
    case "STONE":
      return `${wanted} + ${formatGrams(fault.grams)} Stein`;
    case "BALLOON":
      return `${wanted} \u2212 ${formatGrams(fault.grams)} Ballon`;
  }
}

/** What is wrong with the scales. */
export function describeFault({ fault }: ScalesRound): string {
  const lie = fault.kind === "NONE" ? "" : formatGrams(fault.grams);
  switch (fault.kind) {
    case "NONE":
      return "Die Waage ist ehrlich. Noch.";
    case "STONE":
      return `Der Stein wiegt mit: Die Waage zeigt ${lie} zu viel.`;
    case "BALLOON":
      return `Der Ballon zieht hoch: Die Waage zeigt ${lie} zu wenig.`;
  }
}

/**
 * Above everybody: what their scale shows, and then by how much they missed. The
 * weight alone would not fit to the pointer, because the stone still hangs there.
 */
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
  return describeError(findWeight(pawn, round), round.target);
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
