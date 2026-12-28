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

/** A team as somebody sees it who is on one side or only watches. */
export interface Side {
  readonly team: Team;
  /** Its position in the list, which decides how it looks. */
  readonly number: number;
  readonly isOwn: boolean;
}

/** What somebody has to do themselves comes first. */
export function listSides(
  teams: readonly Team[] | undefined,
  own: number,
): Side[] {
  return (teams ?? [])
    .map((team, number) => ({
      team,
      number,
      isOwn: team.positions.includes(own),
    }))
    .toSorted((one, other) => Number(other.isOwn) - Number(one.isOwn));
}
