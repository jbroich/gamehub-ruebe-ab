import type { BoardView, Choice, Decision } from "../../../shared/board.ts";
import { district } from "../../../shared/map.ts";
import { findStops } from "../../decisions.ts";

/** A place on the board that belongs to an option of the own decision. */
export interface Mark {
  readonly choice: Choice;
  /** The position of the option, starting at 0, like in the panel */
  readonly option: number;
  readonly pad: number;
  /** Only if the option is about somebody and not about the pad below them. */
  readonly figure?: number;
}

/** Shows on the board what an option is about. Passing has no place there. */
export function findMarks(
  { kind, options }: Decision,
  { figures, you }: Pick<BoardView, "figures" | "you">,
): Mark[] {
  const marks: Mark[] = [];
  const add = (mark: Mark) => {
    // Two equal dice, or two ways to the same pad, need only one mark.
    if (marks.every(({ pad }) => pad !== mark.pad)) marks.push(mark);
  };
  for (const [option, choice] of options.entries()) {
    if (typeof choice !== "number") continue;
    switch (kind) {
      case "DIE":
        for (const pad of findStops([figures[you]?.pad ?? 0], choice)) {
          add({ choice, option, pad });
        }
        break;
      case "WAY":
      case "TURF":
      case "EXTEND":
      case "PADLOCK":
      case "HAND_CART":
        add({ choice, option, pad: choice });
        break;
      case "SWAP":
      case "DUEL":
      case "GLUE":
        marks.push({
          choice,
          option,
          pad: figures[choice]?.pad ?? 0,
          figure: choice,
        });
        break;
    }
  }
  return marks;
}

/** The pads somebody thinks about, so that the others can follow. */
export function findPadsInQuestion({
  turn,
  figures,
}: Pick<BoardView, "turn" | "figures">): number[] {
  const pad = turn && figures[turn.figure]?.pad;
  if (pad === undefined) return [];
  switch (turn?.deciding) {
    case "DIE": {
      const stops = turn.dice?.flatMap((die) => findStops([pad], die));
      return [...new Set(stops)];
    }
    case "WAY":
      return (district[pad]?.next ?? []).map(({ to }) => to);
    case "TURF":
    case "EXTEND":
      return [pad];
    default:
      return [];
  }
}
