import { expect, test } from "vitest";
import type { Moment } from "../../src/client/minigames/moment.ts";
import { SlowMotion } from "../../src/client/scene/finale/slow-motion.ts";
import type { Pawn } from "../../src/shared/movement.ts";
import { createPlaygroundPawns } from "../playground.ts";

const [first] = createPlaygroundPawns(1) as [Pawn];
const frameSeconds = 1 / 60;

/** Somebody walks a meter per second, and the clock of the game goes on. */
function momentAt(seconds: number): Moment {
  return {
    phase: "RANKING",
    startsIn: 0,
    step: seconds * 30,
    seenStep: seconds * 30 - 3,
    winners: [0],
    pawns: [{ ...first, x: seconds }],
  };
}

function play(seconds: number) {
  const slowMotion = new SlowMotion();
  const shown = [];
  for (let frame = 0; frame <= seconds * 60; frame++) {
    const elapsed = frame === 0 ? 0 : frameSeconds;
    shown.push(slowMotion.follow(momentAt(frame * frameSeconds), elapsed));
  }
  return shown;
}

test("everything goes on, but much more slowly", () => {
  const shown = play(1.3);
  const last = shown.at(-1)?.moment;
  expect(shown[0]?.moment.pawns[0]?.x).toBe(0);
  expect(last?.pawns[0]?.x).toBeGreaterThan(0.2);
  expect(last?.pawns[0]?.x).toBeLessThan(0.4);
  // The clock of the game fits what is to be seen.
  expect(last?.step).toBeCloseTo((last?.pawns[0]?.x ?? 0) * 30);
  const passed = shown.reduce((sum, { elapsed }) => sum + elapsed, 0);
  expect(passed).toBeCloseTo(last?.pawns[0]?.x ?? 0);
});

test("nobody jumps from one frame to the next", () => {
  const places = play(1.3).map(({ moment }) => moment.pawns[0]?.x ?? 0);
  for (const [index, place] of places.entries()) {
    const distance = place - (places[index - 1] ?? 0);
    expect(distance).toBeGreaterThanOrEqual(0);
    expect(distance).toBeLessThan(frameSeconds);
  }
});

test("nobody celebrates before they are on the stage", () => {
  for (const { moment } of play(0.5)) expect(moment.phase).toBe("PLAYING");
});
