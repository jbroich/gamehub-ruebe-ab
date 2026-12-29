import { useEffect, useRef, useState } from "react";
import type { BoardEvent, BoardView } from "../shared/board.ts";
import type { BoardShow } from "./scene/board/board-show.ts";
import { Director } from "./scene/board/director.ts";
import { findOpening } from "./useBoardShow.ts";

const tickMs = 40;
const nothing: readonly BoardEvent[] = [];

/**
 * What everybody sees happen right now, in the order in which it started. All
 * that is said about the board follows it, so that nobody hears of something
 * before they see it.
 * @param events Only grows, see `Screen`.
 */
export function useRunning(
  show: BoardShow | undefined,
  board: BoardView | undefined,
  events: readonly BoardEvent[],
): readonly BoardEvent[] {
  const [running, setRunning] = useState(nothing);
  const latestShow = useRef(show);
  /** Tells the time as long as there is no scene that does. */
  const blind = useRef<{ director: Director; knownEvents: number }>(undefined);
  const look = useRef(() => {
    const director = blind.current?.director;
    director?.advance(performance.now());
    const cues = latestShow.current?.running ?? director?.running ?? [];
    const seen = cues.map(({ event }) => event);
    setRunning((before) => (isSame(before, seen) ? before : seen));
  });
  useEffect(() => {
    latestShow.current = show;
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
    // The show has got them already, so nobody has to wait for the next tick.
    look.current();
  }, [board, events]);

  const hasBoard = board !== undefined;
  useEffect(() => {
    if (!hasBoard) return;
    const ticks = setInterval(look.current, tickMs);
    return () => {
      clearInterval(ticks);
      setRunning(nothing);
    };
  }, [hasBoard]);
  return running;
}

function isSame(
  one: readonly BoardEvent[],
  other: readonly BoardEvent[],
): boolean {
  return (
    one.length === other.length &&
    one.every((event, position) => event === other[position])
  );
}
