import type { Moment } from "./moment.ts";

/** Something on its way from one figure to another one. */
export interface Journey {
  /** The step in which it leaves, */
  readonly startsAt: number;
  /** and the one in which it arrives. */
  readonly endsAt: number;
  /** Whether the own figure is there when it leaves, */
  readonly isFromOwn: boolean;
  /** and whether it is there when it arrives. */
  readonly isToOwn: boolean;
}

/** Faster than this, nobody would see it coming. */
const shortestJourney = 4;

/**
 * The own figure is shown in the present, all others a bit in the past. So
 * whatever flies between them has to leave the hands of the one and arrive in
 * the hands of the other on two different clocks. This says which step of the
 * journey to show: it only runs a bit faster or slower on the way, and never
 * jumps.
 */
export function findJourneyStep(
  { startsAt, endsAt, isFromOwn, isToOwn }: Journey,
  { step, seenStep }: Pick<Moment, "step" | "seenStep">,
): number {
  const behind = step - seenStep;
  // Both on the clock of the own figure
  const end = endsAt + (isToOwn ? 0 : behind);
  const start = Math.min(
    startsAt + (isFromOwn ? 0 : behind),
    end - Math.min(shortestJourney, endsAt - startsAt),
  );
  if (step <= start) return startsAt + step - start;
  if (step >= end) return endsAt + step - end;
  return startsAt + ((step - start) / (end - start)) * (endsAt - startsAt);
}
