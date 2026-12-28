import {
  findImpact,
  findPeelerRound,
  type PeelerRound,
  type RollerMove,
} from "../../../shared/minigames/peeler.ts";

/** When the roller hit in the round of this step, or Infinity if it has not. */
export function findOwnImpact(
  rounds: readonly PeelerRound[],
  moves: readonly RollerMove[],
  seenStep: number,
): number {
  const round = findPeelerRound(rounds, seenStep);
  const impact = findImpact(moves, seenStep);
  // The movements of the round before are no news anymore.
  return round && impact > round.from ? impact : Infinity;
}
