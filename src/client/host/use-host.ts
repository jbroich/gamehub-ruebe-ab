import { useEffect, useMemo, useRef, useState } from "react";
import type { BoardEvent, BoardView } from "../../shared/board.ts";
import type { PlayerView } from "../../shared/messages.ts";
import { nameOf } from "../news.ts";
import type { BoardShow } from "../scene/board/board-show.ts";
import { Director } from "../scene/board/director.ts";
import { readingMs } from "../sound/babble.ts";
import { findOpening } from "../useBoardShow.ts";
import { type Performance, type Remark, writeScript } from "./script.ts";

const tickMs = 40;

/** Everything Kresse says in this session, as far as it has been played. */
export function usePerformance(
  board: BoardView | undefined,
  players: readonly PlayerView[],
  history: readonly BoardEvent[],
): Performance {
  // Views come much more often than one of these changes.
  const rounds = board?.rounds ?? 0;
  const names = (board?.figures ?? [])
    .map((_, figure) => nameOf(players, figure))
    .join("\n");
  const latest = useRef(history);
  if (history.length !== latest.current.length) latest.current = history;
  const known = latest.current;
  return useMemo(
    () => writeScript(known, { names: names.split("\n"), rounds }),
    [known, names, rounds],
  );
}

/** What stays next to the final ranking. */
export function findLastWords(
  { remarks }: Performance,
  history: readonly BoardEvent[],
): Remark | undefined {
  const end = history.findLast(({ type }) => type === "FINISHED");
  return end && remarks.get(end);
}

/**
 * What she says about the board right now. She says it in the moment in which
 * everybody sees it happen, and never twice.
 * @param events Only grows, see `Screen`.
 * @param isBusy Whether everybody looks at something else.
 */
export function useRemark(options: {
  show: BoardShow | undefined;
  board: BoardView | undefined;
  events: readonly BoardEvent[];
  performance: Performance;
  isBusy: boolean;
}): Remark | undefined {
  const { board, events, isBusy } = options;
  const [remark, setRemark] = useState<Remark>();
  const latest = useRef(options);
  /** Tells the time as long as there is no scene that does. */
  const blind = useRef<{ director: Director; knownEvents: number }>(undefined);
  const [spoken] = useState(() => new WeakSet<BoardEvent>());
  useEffect(() => {
    latest.current = options;
  });

  useEffect(() => {
    if (!board) {
      // The next session begins with a clock of its own.
      blind.current = undefined;
      return;
    }
    const now = performance.now();
    blind.current ??= {
      director: new Director(board, now),
      knownEvents: findOpening(events),
    };
    const { director, knownEvents } = blind.current;
    director.receive(board, events.slice(knownEvents), now);
    blind.current.knownEvents = events.length;
  }, [board, events]);

  const hasBoard = board !== undefined;
  useEffect(() => {
    if (!hasBoard) return;
    let silence: ReturnType<typeof setTimeout> | undefined;
    const ticks = setInterval(() => {
      const director = blind.current?.director;
      director?.advance(performance.now());
      const { show, performance: known, isBusy } = latest.current;
      for (const { event } of show?.running ?? director?.running ?? []) {
        const next = known.remarks.get(event);
        if (!next || spoken.has(event)) continue;
        spoken.add(event);
        if (isBusy) continue;
        setRemark(next);
        clearTimeout(silence);
        silence = setTimeout(() => setRemark(undefined), readingMs(next.text));
      }
    }, tickMs);
    return () => {
      clearInterval(ticks);
      clearTimeout(silence);
      setRemark(undefined);
    };
  }, [hasBoard, spoken]);
  useEffect(() => {
    if (isBusy) setRemark(undefined);
  }, [isBusy]);
  return remark;
}
