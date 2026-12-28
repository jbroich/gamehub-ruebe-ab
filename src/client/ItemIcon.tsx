import type { ReactNode } from "react";
import type { ItemKind } from "../shared/board.ts";

/** The same things as in the scene, small enough for a card. */
const drawings: Readonly<Record<ItemKind, ReactNode>> = {
  THIRD_DIE: (
    <>
      <path fill="#efe4c8" d="M4 6 14 3l6 4v11l-9 3-7-5z" />
      <path fill="none" d="M4 6l7 4 9-3M11 10v11" />
      <path
        fill="#120d18"
        stroke="none"
        d="M6 10h2v2.4H6zM7.6 14h2v2.4h-2zM14.4 12.4h2.2v2.4h-2.2z"
      />
    </>
  ),
  PADLOCK: (
    <>
      <path fill="none" strokeWidth="5" d="M8 12V8c0-6 8-6 8 0v4" />
      <path
        fill="none"
        stroke="#a9b7b0"
        strokeWidth="2"
        d="M8 12V8c0-6 8-6 8 0v4"
      />
      <path fill="#f4d01c" d="M4 11h16v10H4z" />
      <path fill="#120d18" stroke="none" d="M11 13.5h2.4l.6 5h-3.6z" />
    </>
  ),
  CROWBAR: (
    <>
      <path fill="none" strokeWidth="6" d="M4 20 14 7c2-4 6-3 6 1" />
      <path
        fill="none"
        stroke="#e5341c"
        strokeWidth="3"
        d="M4 20 14 7c2-4 6-3 6 1"
      />
    </>
  ),
  HAND_CART: (
    <>
      <path fill="none" strokeWidth="5.5" d="m5 3 3 14h12" />
      <path fill="none" stroke="#2c93b8" strokeWidth="2.5" d="m5 3 3 14h12" />
      <path fill="#c48a4a" d="M10 6h9v8h-7.5z" />
      <circle cx="9" cy="19" r="3" fill="#a9b7b0" />
    </>
  ),
  GLUE: (
    <>
      <path fill="none" strokeWidth="5" d="m13 9 5-7" />
      <path fill="none" stroke="#c48a4a" strokeWidth="2.5" d="m13 9 5-7" />
      <path fill="#5a6a70" d="M4 9h15l-2 12H6z" />
      <path fill="#dfeab0" d="M4 9h15l-.5 3-3 .5v4h-3v-4H4.5z" />
    </>
  ),
};

/** For eyes only, whoever uses it also has to say what it is. */
export function ItemIcon({ item }: { item: ItemKind }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="item"
      aria-hidden="true"
      stroke="#120d18"
      strokeWidth="1.5"
      strokeLinejoin="round"
    >
      {drawings[item]}
    </svg>
  );
}
