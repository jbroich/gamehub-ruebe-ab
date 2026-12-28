import { type Input, type MovePawns, stepsPerSecond } from "../movement.ts";

// The room already exists during the countdown, so that every page knows how slow
// its connection is once it matters. How long it takes is up to the server.

/**
 * So long, something opens between the explanation and the game, before anybody
 * has to look for their own figure.
 */
export const openingSteps = 24;

/**
 * The number that everybody reads and hears, so many seconds before the start.
 * There are only whole seconds to count. Whatever is left over comes first, and
 * belongs to the opening.
 */
export function findCount(
  startsIn: number,
  countdownSteps: number,
): number | undefined {
  const first = Math.floor(countdownSteps / stepsPerSecond);
  const count = Math.max(1, Math.ceil(startsIn));
  return count <= first ? count : undefined;
}

/** Rules count their steps from the start signal, a room from the countdown. */
export function countGameSteps(
  roomStep: number,
  countdownSteps: number,
): number {
  return Math.max(0, roomStep - countdownSteps);
}

/** Server and browser both let the pawns wait like this. */
export function waitForStart(
  move: MovePawns,
  countdownSteps: number,
): MovePawns {
  const translate = (input: Input): Input =>
    input.seenStep === undefined
      ? input
      : { ...input, seenStep: countGameSteps(input.seenStep, countdownSteps) };
  return (pawns, inputs, roomStep) =>
    roomStep <= countdownSteps
      ? [...pawns]
      : move(
          pawns,
          inputs.map(translate),
          countGameSteps(roomStep, countdownSteps),
        );
}
