import type { Contender } from "../contender.ts";
import type { Team } from "../minigame.ts";

/**
 * Which team a group of the ranking is, by its position in the list. -1 without
 * teams, and also in a draw, because then the group consists of both.
 */
export function findTeamNumber(
  group: readonly number[],
  teams: readonly Team[],
  contenders: readonly Contender[],
): number {
  return teams.findIndex(
    ({ positions }) =>
      positions.length === group.length &&
      positions.every((position) => {
        const figure = contenders[position]?.figure;
        return figure !== undefined && group.includes(figure);
      }),
  );
}
