import type { Play } from "./play.ts";
import { findProgress, writeScore } from "./scores.ts";
import { useMoment } from "./use-play.ts";

/** Longer numbers get smaller, so that all of them fit onto a card. */
function sizeOf(text: string): string {
  if (text.length <= 2) return "short";
  return text.length <= 4 ? "medium" : "long";
}

/** The number itself. Jumps whenever something has just landed on it. */
export function ScoreNumber({ play, side }: { play: Play; side: number }) {
  const { feedback } = play;
  const text = useMoment(play, () => {
    const score = feedback.shownScoreOf(side);
    return score ? writeScore(score) : "";
  });
  const landings = useMoment(play, () => feedback.landingsOf(side));
  if (!text) return null;
  return (
    <strong
      // A new element starts its movement from the beginning.
      key={landings}
      className={landings > 0 ? "score landed" : "score"}
      data-size={sizeOf(text)}
    >
      {text}
    </strong>
  );
}

/** How far somebody is, if there is something to reach. */
export function ScoreBar({ play, side }: { play: Play; side: number }) {
  const share = useMoment(play, () => {
    const score = play.feedback.shownScoreOf(side);
    return (score && findProgress(score)) ?? -1;
  });
  if (share < 0) return null;
  return (
    <span className="score-bar" aria-hidden="true">
      <i style={{ transform: `scaleX(${share})` }} />
    </span>
  );
}

/** For whoever is ahead, as long as that is only one. */
export function Crown({ play, side }: { play: Play; side: number }) {
  const isAhead = useMoment(play, () => play.feedback.leader === side);
  return isAhead ? (
    <span className="crown" role="img" aria-label="vorn" />
  ) : null;
}
