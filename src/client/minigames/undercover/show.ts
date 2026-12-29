import type { Look } from "../../../shared/minigames/stroller.ts";
import {
  type Blow,
  undercover,
  type UndercoverDetails,
  type Unmasking,
} from "../../../shared/minigames/undercover.ts";

// Everything here is public. Whatever only the own page may show is in the
// scene and in the flat picture, right next to the own body.

/** Somebody who is to be seen without a mask in this step. */
export function findUnmasking(
  { unmasked }: UndercoverDetails,
  position: number,
  seenStep: number,
): Unmasking | undefined {
  return unmasked.find(
    (one) =>
      one.position === position && seenStep >= one.from && seenStep < one.until,
  );
}

/** All blows that everybody has seen by now. */
export function listSeenBlows(
  { blows }: UndercoverDetails,
  seenStep: number,
): readonly Blow[] {
  return blows.filter(({ step }) => step <= seenStep);
}

export function countPoints(
  details: UndercoverDetails,
  position: number,
  seenStep: number,
): number {
  return listSeenBlows(details, seenStep)
    .filter(({ by }) => by === position)
    .reduce((sum, { victim }) => sum + (victim === undefined ? -1 : 1), 0);
}

/** The window: from 0, closed, over rattling to 1, wide open. */
export function findLook(
  { looks }: UndercoverDetails,
  seenStep: number,
): (Look & { readonly age: number }) | undefined {
  const look = looks.findLast(({ from }) => from <= seenStep);
  return look && seenStep < look.until
    ? { ...look, age: seenStep - look.from }
    : undefined;
}

/** For so many steps, the shutters only rattle. */
export const rattleSteps = 14;

/** An ordinary potato that was hit and is angry about it. */
export function findAngry(
  details: UndercoverDetails,
  seenStep: number,
): (Blow & { readonly age: number })[] {
  return listSeenBlows(details, seenStep)
    .filter(({ victim }) => victim === undefined)
    .map((blow) => ({ ...blow, age: seenStep - blow.step }))
    .filter(({ age }) => age < undercover.punished);
}

/** When an angry potato slaps back, in steps after it was hit. */
export const slapSteps = [16, 30, 44] as const;
