import { stepsPerSecond, type MovePawns } from "../movement.ts";

/**
 * The room already exists during the countdown, so that every page knows how
 * slow its connection is once it matters.
 */
export const countdownSteps = 3 * stepsPerSecond;

/** Rules count their steps from the start signal, a room from the countdown. */
export function countGameSteps(roomStep: number): number {
  return Math.max(0, roomStep - countdownSteps);
}

/** Server and browser both let the pawns wait like this. */
export function waitForStart(move: MovePawns): MovePawns {
  return (pawns, inputs, roomStep) =>
    roomStep <= countdownSteps
      ? [...pawns]
      : move(pawns, inputs, countGameSteps(roomStep));
}
