import type { ReactNode } from "react";
import type { Good } from "../../../shared/minigames/black-market.ts";

const ink = "var(--ink)";

/** The same things as in the scene, as somebody would draw them on a label. */
const drawings: Readonly<Record<Good, ReactNode>> = {
  GOLD: (
    <>
      <path d="M4 32 L10 16 L34 16 L44 32 Z" fill="#f4d01c" />
      <path d="M10 16 L16 10 L38 10 L34 16 Z" fill="#fff0a8" />
      <path d="M34 16 L38 10 L46 25 L44 32 Z" fill="#c99a12" />
    </>
  ),
  SILVER: (
    <>
      <path d="M22 20 L29 23 L15 45 L9 42 Z" fill="#8fa3a8" />
      <ellipse
        cx="30"
        cy="13"
        rx="9"
        ry="12"
        transform="rotate(28 30 13)"
        fill="#c9d6d8"
      />
      <path d="M27 8 Q32 5 35 9" fill="none" stroke="#fff" strokeWidth="3" />
    </>
  ),
  TRUFFLE: (
    <>
      <path
        d="M6 28 Q3 16 14 12 Q22 4 32 10 Q45 11 43 25 Q45 38 31 40 Q20 46 12 39 Q5 37 6 28 Z"
        fill="#54392f"
      />
      <g fill="#2c1c18" stroke="none">
        <circle cx="17" cy="20" r="2.4" />
        <circle cx="28" cy="17" r="2.4" />
        <circle cx="35" cy="26" r="2.4" />
        <circle cx="23" cy="30" r="2.4" />
        <circle cx="13" cy="31" r="2" />
      </g>
    </>
  ),
  SOUP: (
    <>
      <path d="M10 10 L10 38 Q24 46 38 38 L38 10 Z" fill="#e5341c" />
      <path d="M10 20 Q24 27 38 20 L38 31 Q24 38 10 31 Z" fill="#efe4c8" />
      <ellipse cx="24" cy="10" rx="14" ry="5" fill="#c9d6d8" />
    </>
  ),
  SHOE: (
    <>
      <path
        d="M10 6 L25 6 L26 22 Q41 23 44 34 L44 38 L8 38 Q6 24 10 6 Z"
        fill="#8a5a34"
      />
      <path d="M6 37 L45 37 L45 43 L6 43 Z" fill="#2a2530" />
      <path d="M17 13 L25 14 M17 19 L26 20" fill="none" stroke="#efe4c8" />
    </>
  ),
  FISH: (
    <>
      <path d="M34 24 L46 13 L43 24 L46 35 Z" fill="#6f9490" />
      <path d="M2 24 Q14 8 37 24 Q14 40 2 24 Z" fill="#8fb5ae" />
      <path d="M9 19 L14 24 M14 19 L9 24" fill="none" />
      <path d="M21 17 Q25 24 21 31" fill="none" />
    </>
  ),
  RAT: (
    <>
      <path
        d="M34 33 Q47 32 45 20 Q44 13 39 15"
        fill="none"
        stroke="#d98a86"
        strokeWidth="4"
      />
      <path
        d="M3 31 Q8 20 17 19 Q34 12 38 29 Q39 39 28 39 L10 38 Q4 37 3 31 Z"
        fill="#7a6b78"
      />
      <circle cx="17" cy="17" r="5" fill="#d98a86" />
      <circle cx="11" cy="28" r="1.8" fill={ink} />
    </>
  ),
  STINK_BOMB: (
    <>
      <path d="M30 14 Q34 4 42 8" fill="none" strokeWidth="3.4" />
      <circle cx="21" cy="28" r="16" fill="#3a3340" />
      <rect x="23" y="9" width="10" height="8" rx="1.5" fill="#5a6a70" />
      <path d="M13 24 L18 30 M18 24 L13 30" fill="none" stroke="#a8e04a" />
      <path d="M24 24 L29 30 M29 24 L24 30" fill="none" stroke="#a8e04a" />
      <circle cx="43" cy="8" r="3.4" fill="#ff9a1f" />
    </>
  ),
};

export function GoodIcon({ good }: { good: Good }) {
  return (
    <svg
      viewBox="0 0 48 48"
      className="good"
      stroke={ink}
      strokeWidth="2.4"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
    >
      {drawings[good]}
    </svg>
  );
}
