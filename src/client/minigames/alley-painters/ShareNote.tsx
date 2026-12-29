import type { ComponentType } from "react";
import { useMoment } from "../frame/use-play.ts";
import type { CardNoteProps } from "../minigame.ts";
import type { PaintWatch } from "./paint-watch.ts";
import { findPattern, patternSize } from "./patterns.ts";
import "./alley-painters.css";

/** The bar is full with half of the alley, which hardly anybody ever gets. */
const fullShare = 0.5;

/** How much of the alley somebody has, in their own color and pattern. */
export function createShareNote(
  watch: PaintWatch,
): ComponentType<CardNoteProps> {
  return function ShareNote({ play, position }) {
    const share = useMoment(play, () => watch.shareOf(position));
    const width = 100 * Math.min(1, share / fullShare);
    const id = `alley-paint-${position}`;
    return (
      <span className="alley-share" aria-hidden="true">
        <svg style={{ width: `${width}%` }}>
          <pattern
            id={id}
            width="12"
            height="12"
            patternUnits="userSpaceOnUse"
            viewBox={`0 0 ${patternSize} ${patternSize}`}
          >
            <path d={findPattern(position)} />
          </pattern>
          <rect width="100%" height="100%" fill={`url(#${id})`} />
        </svg>
      </span>
    );
  };
}
