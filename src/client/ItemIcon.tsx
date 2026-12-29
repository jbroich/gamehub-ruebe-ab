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
  LONG_FINGERS: (
    <>
      <path fill="#e5341c" d="M8 15h9l1 7H7z" />
      <path
        fill="#efe4c8"
        d="M8 16C5 14 3 11 3.5 9.500c1.5-1 3 1 4 2.500L7 3c1-1.5 2.5-1 3 0l.5 6L11 1.800c1-1.3 2.5-1 3 0L14 9l1-6c1-1.2 2.5-.8 2.8.500L17 10c1-1.5 2-2 3-1 0 3-1 5-3 7z"
      />
    </>
  ),
  SOAP: (
    <>
      <path
        fill="#e58fb0"
        d="M3 13c0-3 3-4 9-4s9 1 9 4v4c0 3-3 4-9 4s-9-1-9-4z"
      />
      <path fill="none" d="M7 13c3-1.5 7-1.5 10 0" />
      <circle cx="7" cy="5" r="2.5" fill="#efe4c8" />
      <circle cx="14" cy="4" r="1.8" fill="#efe4c8" />
    </>
  ),
  LOADED_DIE: (
    <>
      <path fill="#f4d01c" d="M4 6 14 3l6 4v11l-9 3-7-5z" />
      <path fill="none" d="M4 6l7 4 9-3M11 10v11" />
      <path
        fill="#e5341c"
        stroke="none"
        d="m15.5 10 .9 2 2.2-.3-1.4 1.8 1 2-2.1-.6-1.5 1.7-.1-2.3-2-1 2.1-.900z"
      />
    </>
  ),
  BETTING_SLIP: (
    <>
      <path fill="#efe4c8" d="M5 2h14v20l-3-2-2 2-2-2-2 2-2-2-3 2z" />
      <path fill="none" d="M8 6.500h8M8 10h5" />
      <path
        fill="none"
        stroke="#e5341c"
        strokeWidth="2.5"
        d="m8 14.5 2.5 2.5 5-5"
      />
    </>
  ),
  MOVING_VAN: (
    <>
      <path fill="#f4d01c" d="M1.5 5h13v12h-13z" />
      <path fill="#e5341c" d="M14.5 9h4.500l3.5 4v4h-8z" />
      <path fill="#efe4c8" d="M16.5 10.500h2l1.8 2.500h-3.800z" />
      <circle cx="6" cy="18.5" r="2.5" fill="#5a6a70" />
      <circle cx="18" cy="18.5" r="2.5" fill="#5a6a70" />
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
