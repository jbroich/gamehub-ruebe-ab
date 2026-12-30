import type { CSSProperties, ReactNode } from "react";
import { HostAnnouncement } from "../../host/HostSpeech.tsx";
import type { Contender } from "../contender.ts";
import type { Minigame, Team } from "../minigame.ts";
import { figureStyleOf } from "../../characters.ts";
import { Portrait } from "./Portrait.tsx";
import { listSides } from "./teams.ts";

/** Next to the television: what it is about, and nothing that it shows. */
export function LessonPanel({
  game,
  minigame: { title, goal, motto, explanation },
  teams,
  own,
  children,
}: {
  /** The id of the minigame */
  game: string;
  minigame: Minigame;
  teams?: readonly Team[];
  /** The position of the own pawn, or -1 for whoever only watches. */
  own: number;
  /** What it still takes until it begins. */
  children: ReactNode;
}) {
  const isWatching = own < 0;
  return (
    <section className="lesson-panel">
      <h1 style={shrinkToFit(title)}>{title}</h1>
      <p className="goal">{goal ?? motto}</p>
      {listSides(teams, own)
        // Whoever watches wants to know both, everybody else has a side.
        .filter(({ isOwn }) => isOwn || isWatching)
        .map(({ team, number, isOwn }) => (
          <Side key={team.name} team={team} number={number} own={own}>
            {isOwn ? `Du: ${team.name}` : team.name}
          </Side>
        ))}
      <p>{explanation}</p>
      {isWatching && <p>Du schaust diesmal nur zu.</p>}
      <p className="turn-phone">Dreh dein Handy quer, dann siehst du mehr.</p>
      <HostAnnouncement game={game} />
      {children}
    </section>
  );
}

/** So many letters of a single word fit next to the television. */
const mostLetters = 11;

/** A long title gets smaller, because nobody wants to read half a word. */
function shrinkToFit(title: string): CSSProperties {
  const longest = Math.max(...title.split(" ").map(({ length }) => length));
  return { fontSize: `${3.3 * Math.min(1, mostLetters / longest)}em` };
}

function Side({
  team: { task, jobs = [] },
  number,
  own,
  children,
}: {
  team: Team;
  number: number;
  own: number;
  /** The name of the side. */
  children: ReactNode;
}) {
  const job = jobs.find(({ positions }) => positions.includes(own));
  return (
    <p>
      <b className="team-name" data-team={number}>
        {children}
      </b>{" "}
      {job ? `${job.name}: ${job.task}` : task}
    </p>
  );
}

/** Whose face is still behind the instructions, and who has put them down. */
export function Readers({
  contenders,
  unready = [],
  practicing = [],
}: {
  contenders: readonly Contender[];
  unready: readonly number[] | undefined;
  practicing: readonly number[] | undefined;
}) {
  return (
    <ul className="readers" aria-label="Wer bereit ist">
      {contenders.map(({ figure, name, character }) => {
        const isReady = !unready.includes(figure);
        const isPracticing = !isReady && practicing.includes(figure);
        const state = isReady ? "ready" : isPracticing ? "practicing" : "";
        return (
          <li key={figure} className={state} style={figureStyleOf(character)}>
            <Portrait character={character} />
            <span className="for-ears">
              {name} {describeReader(isReady, isPracticing)}
            </span>
            <b aria-hidden="true">
              {isReady ? "✓" : isPracticing ? "übt" : "…"}
            </b>
          </li>
        );
      })}
    </ul>
  );
}

export function describeReader(
  isReady: boolean,
  isPracticing: boolean,
): string {
  if (isReady) return "ist bereit";
  return isPracticing ? "übt noch" : "liest noch";
}
