import type { ReactNode } from "react";
import { Countdown } from "../../Countdown.tsx";
import type { Contender } from "../contender.ts";
import type { KeyHelp, Minigame, Team } from "../minigame.ts";
import { findTeamNumber } from "./teams.ts";

/** What the player has to know before it starts. */
export function Explanation({
  minigame: { explanation, keys },
  teams,
  own,
  remainingMs,
  receivedAt,
}: {
  minigame: Minigame;
  teams?: readonly Team[];
  /** The position of the own pawn, or -1 for whoever only watches. */
  own: number;
  remainingMs: number;
  receivedAt: number;
}) {
  const isWatching = own < 0;
  return (
    <section className="minigame-panel">
      <h2>So läuft das</h2>
      <p>{explanation}</p>
      {teams?.map((team, number) => {
        const isOwn = team.positions.includes(own);
        return (
          <TeamTask key={team.name} team={team} number={number} isOwn={isOwn}>
            {isOwn && <KeyList keys={team.keys} />}
          </TeamTask>
        );
      })}
      {isWatching && <p>Du schaust diesmal nur zu.</p>}
      {!isWatching && <KeyList keys={keys} />}
      <div className="starts-in">
        <span>Los geht’s in</span>
        <Countdown
          remainingMs={remainingMs}
          receivedAt={receivedAt}
          className="seconds"
        />
      </div>
    </section>
  );
}

/** Both sides are explained, but only the own one with its keys. */
function TeamTask({
  team: { name, task },
  number,
  isOwn,
  children,
}: {
  team: Team;
  number: number;
  isOwn: boolean;
  children: ReactNode;
}) {
  return (
    <div className={isOwn ? "team-task own" : "team-task"}>
      <p>
        <b className="team-name" data-team={number}>
          {isOwn ? `Du: ${name}` : name}
        </b>{" "}
        {task}
      </p>
      {children}
    </div>
  );
}

function KeyList({ keys }: { keys: readonly KeyHelp[] }) {
  if (keys.length === 0) return null;
  return (
    <dl>
      {keys.map(({ keys: names, meaning }) => (
        <div key={names}>
          <dt>{names}</dt>
          <dd>{meaning}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Who won, and what is left of the others. */
export function Ranking({
  ranking,
  contenders,
  teams = [],
  verdicts,
}: {
  /** Numbers of figures from best to worst, equal ones share a group. */
  ranking: readonly (readonly number[])[];
  contenders: readonly Contender[];
  teams?: readonly Team[];
  verdicts: Minigame["verdicts"];
}) {
  const list = new Intl.ListFormat("de");
  const nameOf = (figure: number) =>
    contenders.find((contender) => contender.figure === figure)?.name ?? "";
  const { winner, others, draw = winner } = verdicts;
  const best = ranking.length > 1 ? winner : draw;
  return (
    <section className="minigame-panel">
      <h2>Ergebnis</h2>
      <ol className="placements">
        {ranking.map((group, index) => {
          const team = teams[findTeamNumber(group, teams, contenders)];
          // Teams are first or second, no matter how many belong to them.
          const placement = team
            ? index + 1
            : ranking.slice(0, index).flat().length + 1;
          const isWinner = placement === 1;
          const names = list.format(group.map(nameOf));
          return (
            <li key={index} className={isWinner ? "winner" : ""}>
              <b>
                {placement}. {team?.name ?? names}
              </b>
              <span>{isWinner ? best : others}</span>
              {team && <p>{names}</p>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
