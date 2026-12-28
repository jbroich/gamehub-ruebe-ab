import { useState } from "react";
import { hasFallen, stepsPerSecond } from "../../../shared/movement.ts";
import type { Contender } from "../contender.ts";
import type { Moment } from "../moment.ts";
import type { Play } from "./play.ts";
import { useMoment } from "./use-play.ts";

/** Longer than that, nobody has to be told that it started. */
const startSignalSeconds = 0.9;

/** What everybody has to see at a glance: 3, 2, 1, Los! */
export function Countdown({ play }: { play: Play }) {
  const text = useMoment(play, announceStart);
  // A new element starts its movement from the beginning.
  return text ? (
    <p key={text} className="signal" aria-hidden="true">
      {text}
    </p>
  ) : null;
}

export function announceStart({ phase, startsIn, step }: Moment): string {
  if (phase === "COUNTDOWN") return String(Math.max(1, Math.ceil(startsIn)));
  const isStarting = step < startSignalSeconds * stepsPerSecond;
  return phase === "PLAYING" && isStarting ? "Los!" : "";
}

/** Tells who is out, as soon as it happens. */
export function Exits({
  play,
  contenders,
  describe,
}: {
  play: Play;
  contenders: readonly Contender[];
  describe: (names: readonly string[]) => string;
}) {
  const out = useMoment(play, listFallen);
  const [news, setNews] = useState({ out, text: "" });
  if (news.out !== out) {
    const known = news.out.split(",");
    const fresh = out.split(",").filter((one) => one && !known.includes(one));
    const list = fresh.map(
      (position) => contenders[Number(position)]?.name ?? "",
    );
    setNews({ out, text: list.length > 0 ? describe(list) : "" });
  }
  return (
    <p className="exit-news" role="status">
      {news.text && <span key={out}>{news.text}</span>}
    </p>
  );
}

/** Tells what the game itself has to say, in the same place. */
export function RoundNews({
  play,
  contenders,
}: {
  play: Play;
  contenders: readonly Contender[];
}) {
  const names = contenders.map(({ name }) => name);
  const text = useMoment(
    play,
    (moment) => play.round.tellNews?.(moment, names) ?? "",
  );
  return (
    <p className="exit-news" role="status">
      {text && <span key={text}>{text}</span>}
    </p>
  );
}

/** A text, because React compares those by their content. */
function listFallen({ pawns }: Moment): string {
  return pawns
    .flatMap((pawn, position) => (hasFallen(pawn) ? [position] : []))
    .join();
}
