import type { ReactNode } from "react";
import type { BoardView } from "../shared/board.ts";
import { gang } from "../shared/gang.ts";
import type { PlayerView } from "../shared/messages.ts";
import { characterOf } from "./characters.ts";
import { areaOf, nameOf } from "./news.ts";

/** Who has how much, and what everybody is up to. One card for each of them. */
export function Standings({
  board,
  players,
}: {
  board: BoardView;
  players: PlayerView[];
}) {
  return (
    <ul className="standings" aria-label="Wer was hat">
      {board.figures.map((figure, number) => {
        const player = players.find((one) => one.figure === number);
        const turfs = board.turfs.filter(({ owner }) => owner === number);
        return (
          <li
            key={number}
            data-figure={gang[characterOf(players, number)]?.id}
            className={player?.you ? "own" : ""}
          >
            <b>
              {nameOf(players, number)}
              {player?.you && <span className="unseen"> (du)</span>}
            </b>
            <Count label="Kohle" value={figure.cash}>
              <path
                className="notes"
                d="M2 7 18 3l4 9-16 5zM3 11v5l4 5 16-5v-5"
              />
              <path className="band" d="m9 5.3 4 9.5v5" />
            </Count>
            <Count label="Reviere" value={turfs.length}>
              <path className="pole" d="M5 2v21" />
              <path className="cloth" d="m6 3 16 4-5 4 4 5-15-1z" />
            </Count>
            <small>
              {player && describeRole(player)}
              {figure.deciding ? "grübelt …" : areaOf(figure.pad)}
            </small>
          </li>
        );
      })}
    </ul>
  );
}

/** A number with a small drawing instead of a word. */
function Count({
  label,
  value,
  children,
}: {
  label: string;
  value: number;
  children: ReactNode;
}) {
  return (
    <span className="count">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {children}
      </svg>
      <span className="unseen">{label}: </span>
      {value}
    </span>
  );
}

function describeRole({ bot, present }: PlayerView): string {
  if (bot) return "Bot, ";
  return present ? "" : "Bot springt ein, ";
}
