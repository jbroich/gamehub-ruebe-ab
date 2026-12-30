import { useEffect, useState, useSyncExternalStore } from "react";
import type { ContestPhase, ContestView } from "../../../shared/contest.ts";
import type { Connection } from "../../connection.ts";
import { Keys, listenToKeys } from "../../keyboard.ts";
import type { Minigame } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { LivePlay, type Play } from "./play.ts";

const phases: readonly ContestPhase[] = [
  "EXPLAINING",
  "COUNTDOWN",
  "PLAYING",
  "RANKING",
];

/** Whether another round began, because a contest never goes back in time. */
export function isNextContest(before: ContestView, now: ContestView): boolean {
  return (
    now.game !== before.game ||
    now.figures.join() !== before.figures.join() ||
    phases.indexOf(now.phase) < phases.indexOf(before.phase)
  );
}

/**
 * Counts the contests this page has seen. Two duels may follow each other
 * without the board in between, and the second one must not go on with the first.
 */
export function useContestNumber(contest: ContestView): number {
  const [seen, setSeen] = useState({ contest, number: 0 });
  if (seen.contest === contest) return seen.number;
  const isNext = isNextContest(seen.contest, contest);
  const number = isNext ? seen.number + 1 : seen.number;
  setSeen({ contest, number });
  return number;
}

/**
 * Runs a minigame for as long as the calling component is on the page. Whoever
 * has no keyboard presses the `keys` some other way.
 */
export function usePlay(
  minigame: Minigame,
  contest: ContestView,
  you: number,
  connection: Pick<Connection, "send" | "onSnapshot">,
): { readonly play: Play; readonly keys: Keys } {
  const [keys] = useState(() => new Keys());
  const [play] = useState(
    () =>
      new LivePlay({
        round: minigame.start(
          contest.details,
          contest.figures.length,
          contest.privateDetails,
        ),
        contest,
        own: contest.figures.indexOf(you),
        send: (message) => connection.send(message),
      }),
  );
  // Every view brings news, but none of them may start the game over.
  useEffect(() => play.update(contest), [play, contest]);

  useEffect(() => {
    const readInput = () => keys.read();
    const stopListening = listenToKeys(keys, window);
    const stopSnapshots = connection.onSnapshot((snapshot) =>
      play.receive(snapshot, performance.now()),
    );
    // Runs since before the scene was loaded, so in every frame it comes first.
    let frame = requestAnimationFrame(function advance() {
      frame = requestAnimationFrame(advance);
      play.advance(performance.now(), readInput);
    });
    return () => {
      cancelAnimationFrame(frame);
      stopSnapshots();
      stopListening();
    };
  }, [play, keys, connection]);
  return { play, keys };
}

type Simple = string | number | boolean;

/** Something about the current moment. Only a new value renders again. */
export function useMoment<Value extends Simple>(
  play: Play,
  read: (moment: Moment) => Value,
): Value {
  return useSyncExternalStore(play.subscribe, () => read(play.moment));
}

/** The same for texts, which stay long enough to read them. */
export function useGlance<Value extends Simple>(
  play: Play,
  read: (moment: Moment) => Value,
): Value {
  return useSyncExternalStore(play.subscribe, () => read(play.glance));
}
