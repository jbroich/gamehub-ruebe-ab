import { findFrame } from "./touch/visible-area.ts";
import { useEffect, useRef, useState, type RefObject } from "react";
import { watchMs, type BoardEvent, type BoardView } from "../shared/board.ts";
import type { ContestView } from "../shared/contest.ts";
import type { PlayerView } from "../shared/messages.ts";
import { characterOf } from "./characters.ts";
import type { BoardShow } from "./scene/board/board-show.ts";
import type { DistrictScene } from "./scene/district-scene.ts";
import type { Cover } from "./scene/view.ts";

/**
 * Plays the board in the scene, as soon as there are both. Without a scene, the
 * game goes on without it.
 * @param events Only grows, see `Screen`.
 */
export function useBoardShow(
  scene: DistrictScene | undefined,
  board: BoardView | undefined,
  players: readonly PlayerView[],
  events: readonly BoardEvent[],
): BoardShow | undefined {
  const [show, setShow] = useState<BoardShow>();
  const latest = useRef({ board, players, events });
  const knownEvents = useRef(0);
  useEffect(() => {
    latest.current = { board, players, events };
  });

  const hasBoard = board !== undefined;
  useEffect(() => {
    if (!scene || !hasBoard) return;
    let isOver = false;
    let opened: BoardShow | undefined;
    async function open(stage: DistrictScene): Promise<void> {
      // Loaded late like the scene, because it needs all of three.js.
      const { BoardShow } = await import("./scene/board/board-show.ts");
      const { board, players, events } = latest.current;
      if (isOver || !board) return;
      knownEvents.current = findOpening(events);
      const characters = board.figures.map((_, figure) =>
        characterOf(players, figure),
      );
      opened = new BoardShow(stage, board, characters);
      setShow(opened);
    }
    // The page alone is enough to go on playing.
    open(scene).catch((error: unknown) => console.error(error));
    return () => {
      isOver = true;
      opened?.close();
      setShow(undefined);
    };
  }, [scene, hasBoard]);

  useEffect(() => {
    if (!show || !board) return;
    show.receive(board, events.slice(knownEvents.current));
    knownEvents.current = events.length;
  }, [show, board, events]);
  return show;
}

/**
 * From which event on the show has something to tell. The scene is never ready
 * in time for the first turn, and nobody may miss that a round begins or whose
 * turn it is.
 */
export function findOpening(events: readonly BoardEvent[]): number {
  const start = events.findLastIndex(
    ({ type }) => type === "TURN_STARTED" || type === "ROUND_STARTED",
  );
  const hasBegun = events.slice(start).some(({ type }) => type === "PICKED");
  return start < 0 || hasBegun ? events.length : start;
}

/** How long a page without a scene shows who is with whom, if that just came. */
export function findBriefingMs(events: readonly BoardEvent[]): number {
  return events.at(-1)?.type === "TEAMS_DRAWN" ? watchMs.TEAMS_DRAWN : 0;
}

/**
 * Whether it is time to leave the board for the contest. The server starts it at
 * once, but whatever leads there still has to be seen.
 * @param blindMs How long there is something to read without a scene.
 */
export function useCurtain(
  show: BoardShow | undefined,
  contest: ContestView | undefined,
  blindMs = 0,
): boolean {
  const [isOpen, setIsOpen] = useState(false);
  const latest = useRef({ show, blindMs });
  useEffect(() => {
    latest.current = { show, blindMs };
  });
  const hasContest = contest !== undefined;
  useEffect(() => {
    if (!hasContest) return;
    const timeLeft = latest.current.show?.timeLeft ?? latest.current.blindMs;
    const timer = setTimeout(() => setIsOpen(true), timeLeft);
    return () => {
      clearTimeout(timer);
      setIsOpen(false);
    };
    // A scene that is ready in the middle of a contest must not interrupt it.
  }, [hasContest]);
  // Nobody may miss the start, however much there still is to be seen.
  const hasTime =
    contest?.phase === "EXPLAINING" && (show !== undefined || blindMs > 0);
  return hasContest && (isOpen || !hasTime);
}

/**
 * Keeps the figures out from behind whatever lies on the scene.
 * @param cover The parent of everything that does
 * @param content Has to change whenever something else is in there.
 */
export function useCover(
  show: BoardShow | undefined,
  cover: RefObject<HTMLElement | null>,
  content?: string,
): void {
  useEffect(() => {
    if (!show || !cover.current) return;
    const elements = [...cover.current.children];
    const measure = () => show.keepClear(measureCover(elements));
    const observer = new ResizeObserver(measure);
    for (const element of [document.documentElement, ...elements]) {
      observer.observe(element);
    }
    return () => {
      observer.disconnect();
      show.keepClear({ left: 0, bottom: 0, top: 0 });
    };
  }, [show, cover, content]);
}

/** Whatever goes from side to side at the bottom or top, or fills the left side. */
function measureCover(elements: readonly Element[]): Cover {
  let left = 0;
  let bottom = 0;
  let top = 0;
  const frame = findFrame();
  const { width: frameWidth, height: frameHeight } = frame;
  for (const element of elements) {
    const seen = element.getBoundingClientRect();
    const box = {
      top: seen.top - frame.top,
      bottom: seen.bottom - frame.top,
      left: seen.left - frame.left,
      right: seen.right - frame.left,
      width: seen.width,
      height: seen.height,
    };
    const isAtBottom = box.height > 0 && box.bottom > frameHeight * 0.8;
    const isFromSideToSide = box.width > frameWidth * 0.6;
    if (isAtBottom && isFromSideToSide) {
      bottom = Math.max(bottom, 1 - box.top / frameHeight);
    } else if (isFromSideToSide && box.bottom < frameHeight * 0.5) {
      top = Math.max(top, box.bottom / frameHeight);
    } else if (box.height > frameHeight * 0.6 && box.left < frameWidth * 0.1) {
      left = Math.max(left, box.right / frameWidth);
    }
  }
  return { left, bottom, top };
}
