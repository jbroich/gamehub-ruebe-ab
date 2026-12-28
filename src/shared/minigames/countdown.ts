import type { Input, MovePawns } from "../movement.ts";

// The room already exists during the countdown, so that every page knows how slow
// its connection is once it matters. How long it takes is up to the server.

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
