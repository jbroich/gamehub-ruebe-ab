import type { Vector3 } from "three";
import type { Mood } from "../district/crowd.ts";
import type { Director } from "./director.ts";

/** After this share of a trap, everybody has seen it. */
const frightShare = 0.7;

/** What the neighbors get to see of the game, for `Crowd`. */
export function readMood(
  director: Pick<Director, "turn" | "running" | "progressOf">,
  isOver: boolean,
  positionOf: (figure: number) => Vector3 | undefined,
): Mood {
  const { turn, running } = director;
  const gaze = turn && positionOf(turn.figure);
  const trap = running.find(({ event }) => event.type === "TRAPPED");
  const isCheering = isOver && director.running.length === 0;
  if (trap?.event.type !== "TRAPPED") return { gaze, isCheering };
  const place = positionOf(trap.event.figure);
  const strength = 1 - director.progressOf(trap) / frightShare;
  if (!place || strength <= 0) return { gaze, isCheering };
  return { gaze, isCheering, fright: { place, strength } };
}
