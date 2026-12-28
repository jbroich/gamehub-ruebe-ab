import type { Contender } from "../contender.ts";
import type { Minigame, Team } from "../minigame.ts";

export interface Headline {
  readonly title: string;
  /** Which side that was, if there were two of them. */
  readonly team?: string;
  /** What the game has to say about it. */
  readonly verdict: string;
}

/** With more names than that, nobody reads to the end of the line. */
const mostNames = 3;

/**
 * Who won, for the largest letters of the whole game.
 * @param groups Positions from best to worst, equal ones share a group.
 * @param own The position of the own pawn, or -1.
 */
export function writeHeadline(
  groups: readonly (readonly number[])[],
  {
    contenders,
    teams = [],
    own,
    verdicts: { winner, draw = winner },
  }: {
    contenders: readonly Contender[];
    teams?: readonly Team[];
    own: number;
    verdicts: Minigame["verdicts"];
  },
): Headline {
  const [winners = []] = groups;
  if (groups.length < 2) return { title: "Unentschieden", verdict: draw };
  const team = teams.find(({ positions }) =>
    winners.every((position) => positions.includes(position)),
  )?.name;
  const isAlone = winners.length === 1;
  const names = winners.map((position) => contenders[position]?.name ?? "");
  const list = new Intl.ListFormat("de").format(names);
  const title = winners.includes(own)
    ? isAlone
      ? "Du gewinnst!"
      : "Ihr gewinnt!"
    : isAlone
      ? `${list} gewinnt`
      : names.length > mostNames
        ? "Die Mehrheit gewinnt"
        : `${list} gewinnen`;
  return { title, team, verdict: winner };
}
