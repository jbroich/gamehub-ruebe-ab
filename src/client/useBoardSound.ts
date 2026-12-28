import { useEffect, useRef } from "react";
import type { BoardEvent, BoardView } from "../shared/board.ts";
import type { PlayerView } from "../shared/messages.ts";
import { characterOf } from "./characters.ts";
import type { BoardShow } from "./scene/board/board-show.ts";
import { BlindShow, boardDesigns, BoardSounds } from "./sound/board-sounds.ts";
import { pageSound } from "./sound/page-sound.ts";

/** The scene is almost ready by then. Until that is clear, nobody plays. */
const patienceMs = 2500;
const tickMs = 25;

/**
 * Lets the board be heard. The scene says when, and without a scene the events
 * themselves do, at the same pace.
 * @param events Only grows, see `Screen`.
 */
export function useBoardSound(
  show: BoardShow | undefined,
  board: BoardView | undefined,
  players: readonly PlayerView[],
  events: readonly BoardEvent[],
): void {
  const latest = useRef({ board, players, events });
  const blindShow = useRef<{ show: BlindShow; knownEvents: number }>(undefined);
  useEffect(() => {
    latest.current = { board, players, events };
  });
  useEffect(() => pageSound.mixer.prepare(boardDesigns), []);

  const hasBoard = board !== undefined;
  useEffect(() => {
    const { board, players } = latest.current;
    if (!hasBoard || !board) return;
    const sounds = new BoardSounds(pageSound.mixer, {
      you: board.you,
      characters: board.figures.map((_, figure) =>
        characterOf(players, figure),
      ),
    });
    if (show) {
      const findPan = (figure: number) => show.findPan(figure);
      show.onAdvance = (director) => sounds.follow(director, findPan);
      return () => {
        show.onAdvance = undefined;
      };
    }
    let ticks: ReturnType<typeof setInterval> | undefined;
    const patience = setTimeout(() => {
      const { board, events } = latest.current;
      if (!board) return;
      const now = performance.now();
      const blind = new BlindShow(sounds, board, now);
      blindShow.current = { show: blind, knownEvents: events.length };
      ticks = setInterval(() => blind.advance(performance.now()), tickMs);
    }, patienceMs);
    return () => {
      clearTimeout(patience);
      clearInterval(ticks);
      blindShow.current = undefined;
    };
  }, [show, hasBoard]);

  useEffect(() => {
    const blind = blindShow.current;
    if (!blind || !board) return;
    const news = events.slice(blind.knownEvents);
    blind.knownEvents = events.length;
    blind.show.receive(board, news, performance.now());
  }, [board, events]);
}
