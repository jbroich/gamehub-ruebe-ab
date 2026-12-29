import { useEffect, useMemo, useRef, useState } from "react";
import {
  type BoardEvent,
  type BoardView,
  isShowEvent,
} from "../../shared/board.ts";
import type { PlayerView } from "../../shared/messages.ts";
import { nameOf } from "../news.ts";
import { readingMs } from "../sound/babble.ts";
import { type Performance, type Remark, writeScript } from "./script.ts";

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
 * What she says in the show after the last round. Whatever she has no words for
 * belongs to what she has said before.
 */
export function findShowRemark(
  { remarks }: Performance,
  history: readonly BoardEvent[],
): Remark | undefined {
  const step = history.findLast(
    (event) => isShowEvent(event) && event.type !== "AWARD_COUNTED",
  );
  return step && remarks.get(step);
}

/** She may finish her sentence, but begins none after so long. */
const longestSilenceMs = 4000;

/**
 * What she says about the board right now. She never talks into anything that
 * somebody has to read, but waits until that is over, and says nothing if that
 * takes too long. Nothing is said twice.
 * @param running What everybody sees happen.
 * @param mayBegin Whether nobody has to read anything else.
 * @param mustStop Whether everybody has to look at something else at once.
 */
export function useRemark({
  running,
  performance: known,
  mayBegin,
  mustStop,
}: {
  running: readonly BoardEvent[];
  performance: Performance;
  mayBegin: boolean;
  mustStop: boolean;
}): Remark | undefined {
  const [remark, setRemark] = useState<Remark>();
  /** The latest thing she wants to say, and until when it is worth it. */
  const [waiting, setWaiting] = useState<{ remark: Remark; until: number }>();
  const [heard] = useState(() => new WeakSet<BoardEvent>());

  useEffect(() => {
    for (const event of running) {
      if (heard.has(event)) continue;
      heard.add(event);
      const next = known.remarks.get(event);
      const until = performance.now() + longestSilenceMs;
      if (next) setWaiting({ remark: next, until });
    }
  }, [running, known, heard]);

  useEffect(() => {
    if (!waiting || !mayBegin) return;
    setWaiting(undefined);
    if (performance.now() < waiting.until) setRemark(waiting.remark);
  }, [waiting, mayBegin]);

  useEffect(() => {
    if (!remark) return;
    const silence = setTimeout(
      () => setRemark(undefined),
      readingMs(remark.text),
    );
    return () => clearTimeout(silence);
  }, [remark]);

  useEffect(() => {
    if (mustStop) setRemark(undefined);
  }, [mustStop]);
  return mustStop ? undefined : remark;
}
