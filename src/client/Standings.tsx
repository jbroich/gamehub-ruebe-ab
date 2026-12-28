import type { ReactNode } from "react";
import { rules, type BoardView, type ItemKind } from "../shared/board.ts";
import type { PlayerView } from "../shared/messages.ts";
import { characterOf, figureStyleOf } from "./characters.ts";
import { ItemIcon } from "./ItemIcon.tsx";
import { itemTexts } from "./items.ts";
import { areaOf, nameOf } from "./news.ts";
import { findNextFigure } from "./turns.ts";

/** Who has how much, one card for everybody in the order of their turns. */
export function Standings({
  board,
  players,
}: {
  board: BoardView;
  players: PlayerView[];
}) {
  const { order, turn, figures, turfs, awards = [] } = board;
  const next = findNextFigure(board);
  const turnPosition = turn ? order.indexOf(turn.figure) : 0;
  return (
    <ol className="standings" aria-label="Wer wann dran ist und was hat">
      {order.map((number, position) => {
        const player = players.find((one) => one.figure === number);
        const { cash = 0, pad = 0, items, isStuck } = figures[number] ?? {};
        const ownTurfs = turfs.filter(({ owner }) => owner === number);
        const ownAwards = awards.filter((award) =>
          award.figures.includes(number),
        );
        const hasTurn = turn?.figure === number;
        const classNames = [
          player?.you && "own",
          hasTurn && "turn",
          position < turnPosition && "done",
        ];
        return (
          <li
            key={number}
            style={figureStyleOf(characterOf(players, number))}
            className={classNames.filter(Boolean).join(" ")}
            aria-current={hasTurn ? "step" : undefined}
          >
            {hasTurn && <em>dran</em>}
            {next === number && <em>gleich</em>}
            <b>
              {nameOf(players, number)}
              {player?.you && <span className="for-ears"> (du)</span>}
            </b>
            <Count label="Kohle" value={cash}>
              <path
                className="notes"
                d="M2 7 18 3l4 9-16 5zM3 11v5l4 5 16-5v-5"
              />
              <path className="band" d="m9 5.3 4 9.5v5" />
            </Count>
            <Count label="Reviere" value={ownTurfs.length + ownAwards.length}>
              <path className="pole" d="M5 2v21" />
              <path className="cloth" d="m6 3 16 4-5 4 4 5-15-1z" />
            </Count>
            <small>
              {player && describeRole(player)}
              {isStuck ? "klebt fest" : areaOf(pad)}
            </small>
            <Bag items={items} />
          </li>
        );
      })}
    </ol>
  );
}

/** Everybody sees what everybody carries, and how much still fits in. */
function Bag({ items = [] }: { items?: readonly ItemKind[] }) {
  const names = items.map((item) => itemTexts[item].name);
  return (
    <span className="bag" title={names.join(", ")}>
      {names.length > 0 && (
        <span className="for-ears">Tasche: {names.join(", ")}</span>
      )}
      {Array.from({ length: rules.mostItems }, (_, slot) => {
        const item = items[slot];
        return <i key={slot}>{item && <ItemIcon item={item} />}</i>;
      })}
    </span>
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
      <span className="for-ears">{label}: </span>
      {value}
    </span>
  );
}

function describeRole({ bot, present }: PlayerView): string {
  if (bot) return "Bot, ";
  return present ? "" : "Bot springt ein, ";
}
