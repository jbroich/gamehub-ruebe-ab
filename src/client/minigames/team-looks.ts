/**
 * How everybody recognizes the two teams, in every game: the first one is light
 * and plain, the second one is dark and striped. Never by color alone.
 */
export interface TeamLook {
  readonly main: string;
  readonly stripe: string;
}

export const teamLooks: readonly [TeamLook, TeamLook] = [
  { main: "#efe4c8", stripe: "#2c93b8" },
  { main: "#2a1c30", stripe: "#e5341c" },
];

/** By the number of the team. -1 for games without any. */
export function findTeamLook(team: number): TeamLook | undefined {
  return teamLooks[team];
}

/**
 * Whether it takes rings on the ground to tell the teams apart. If a few play
 * against all others, they do something else anyway, and a red ring below
 * everybody would only look like a warning.
 */
export function needsTeamRings(
  teams: readonly { readonly positions: readonly number[] }[],
): boolean {
  const [one, other] = teams;
  return one?.positions.length === other?.positions.length;
}
