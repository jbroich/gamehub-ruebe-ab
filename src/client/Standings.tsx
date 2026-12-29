import type { ReactNode } from "react";
import {
  countTurfs,
  rules,
  type BoardView,
  type ItemKind,
} from "../shared/board.ts";
import type { PlayerView } from "../shared/messages.ts";
import { characterOf, figureStyleOf } from "./characters.ts";
import { ItemIcon } from "./ItemIcon.tsx";
import { itemTexts } from "./items.ts";
import { nameOf } from "./news.ts";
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
  const leaders = findLeaders(board);
  const turnPosition = turn ? order.indexOf(turn.figure) : 0;
  return (
    <ol className="standings" aria-label="Wer wann dran ist und was hat">
      {order.map((number, position) => {
        const player = players.find((one) => one.figure === number);
        const { cash = 0, items, isStuck } = figures[number] ?? {};
        const { length: towerCount } = turfs.filter(
          ({ owner, isExtended }) => owner === number && isExtended,
        );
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
              {leaders.includes(number) && <Crown />}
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
            <Count
              label="Reviere"
              value={countTurfs(turfs, number) + ownAwards.length}
            >
              <path className="pole" d="M5 2v21" />
              <path className="cloth" d="m6 3 16 4-5 4 4 5-15-1z" />
            </Count>
            <small>
              {isStuck ? "klebt fest" : player && describeRole(player)}
            </small>
            <Bag items={items}>
              {towerCount > 0 && <Towers count={towerCount} />}
            </Bag>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Whoever would win right now, by the same rules as at the end. Nobody, as long
 * as nobody is ahead of anybody, like in the beginning.
 */
export function findLeaders({
  figures,
  turfs,
  awards = [],
}: Pick<BoardView, "figures" | "turfs" | "awards">): number[] {
  const scores = figures.map(({ cash }, figure) => {
    const bought = countTurfs(turfs, figure);
    const given = awards.filter((award) => award.figures.includes(figure));
    // Turfs count first, then the bought ones, and then the cash.
    return [bought + given.length, bought, cash] as const;
  });
  const [best] = scores.toSorted(
    (one, other) => other[0] - one[0] || other[1] - one[1] || other[2] - one[2],
  );
  if (!best || best[0] === 0) return [];
  const leaders = [...scores.keys()].filter((figure) =>
    scores[figure]?.every((value, index) => value === best[index]),
  );
  return leaders.length < figures.length ? leaders : [];
}

function Crown() {
  return (
    <svg
      className="leader-crown"
      viewBox="0 0 26 20"
      role="img"
      aria-label="Führt: "
    >
      <path d="M2 18 1 4l7 6 5-9 5 9 7-6-1 14z" />
    </svg>
  );
}

/** Everybody sees what everybody carries, and how much still fits in. */
function Bag({
  items = [],
  children,
}: {
  items?: readonly ItemKind[] | undefined;
  /** What else fits into the row */
  children: ReactNode;
}) {
  const names = items.map((item) => itemTexts[item].name);
  return (
    <span className="bag" title={names.join(", ")}>
      {children}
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

/** They count twice, which the number of turfs already contains. */
function Towers({ count }: { count: number }) {
  const isCrowded = count > 2;
  const label = count === 1 ? "davon 1 Wachturm" : `davon ${count} Wachtürme`;
  return (
    <span className="towers" title={label}>
      <span className="for-ears">{label}</span>
      {Array.from({ length: isCrowded ? 1 : count }, (_, index) => (
        <svg key={index} viewBox="0 0 16 24" aria-hidden="true">
          <path
            className="pole"
            d="m4 13-2 10M12 13l2 10M3 20l9-6M13 20l-9-6"
          />
          <path className="cloth" d="M8 1 1 8h2v6h10V8h2z" />
        </svg>
      ))}
      {isCrowded && <span aria-hidden="true">{count}</span>}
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
  if (bot) return "Bot";
  return present ? "" : "Bot springt ein";
}
