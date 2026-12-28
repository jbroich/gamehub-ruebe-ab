import { expect, test } from "vitest";
import type { Moment } from "../../src/client/minigames/moment.ts";
import { actionOf } from "../../src/client/scene/figures/follow-pawn.ts";
import { Footing } from "../../src/client/scene/minigame/footing.ts";
import {
  type Arena,
  createPawn,
  idle,
  type Input,
  movePawns,
  type Pawn,
  stepsPerSecond,
} from "../../src/shared/movement.ts";

const height = 0.9;
/** Everything to the right of the middle is a ramp. */
const arena: Arena = {
  halfWidth: 20,
  halfDepth: 20,
  edge: "WALL",
  obstacles: [{ x: 5, z: 0, halfWidth: 5, halfDepth: 20, height }],
};

/** What a scene shows of a pawn, and how high its marker lies. */
function play(
  start: Pawn,
  steps: number,
  inputAt: (step: number) => Input,
  framesPerStep = 1,
) {
  const footing = new Footing();
  let pawns = [start];
  const show = (now: number) => {
    const moment: Moment = {
      ...{ phase: "PLAYING", startsIn: 0, winners: [] },
      ...{ step: now, seenStep: now, pawns },
    };
    const [shown] = footing.follow(moment).pawns;
    if (!shown) throw new Error("The pawn is gone");
    return { action: actionOf(shown), ground: footing.groundOf(0), shown };
  };
  // Everybody is explained the game first, and stands around for that.
  show(-1);
  return Array.from({ length: steps }, (_, step) => {
    pawns = movePawns(pawns, [inputAt(step)], arena);
    return Array.from({ length: framesPerStep }, (_, frame) =>
      show(step + frame / framesPerStep),
    );
  }).flat();
}

const onRamp = { ...createPawn(5, 0), y: height };

test("whoever stands on a ramp stands, and does not jump", () => {
  const frames = play(onRamp, stepsPerSecond, () => idle);
  expect(new Set(frames.map(({ action }) => action))).toEqual(
    new Set(["STAND"]),
  );
  expect(frames.at(-1)?.ground).toBe(height);
});

test("whoever runs on a ramp runs", () => {
  const frames = play(onRamp, 20, () => ({ ...idle, z: 1 }));
  expect(frames.at(-1)?.action).toBe("RUN");
});

test.each([
  ["on the ground", createPawn(-5, 0), 0],
  ["on a ramp", onRamp, height],
])("nobody stands still at the top of a jump %s", (_, start, ground) => {
  const jump = (step: number) => ({ ...idle, jump: step === 0 });
  // The rules only move 30 times a second, but a screen draws more often.
  for (const framesPerStep of [1, 4]) {
    const frames = play(start, stepsPerSecond, jump, framesPerStep);
    const actions = frames.map(({ action }) => action);
    const landed = actions.indexOf("STAND");
    expect(landed).toBeGreaterThan(14 * framesPerStep);
    expect(new Set(actions.slice(0, landed))).toEqual(new Set(["JUMP"]));
    expect(new Set(actions.slice(landed))).toEqual(new Set(["STAND"]));
    // The marker waits below for whoever is in the air.
    expect(new Set(frames.map((frame) => frame.ground))).toEqual(
      new Set([ground]),
    );
  }
});

test("whoever jumps onto a ramp stands on it, and leaves it again", () => {
  const start = createPawn(-0.9, 0);
  const frames = play(start, 60, (step) => ({
    ...idle,
    x: step < 22 ? 1 : step > 30 ? -1 : 0,
    jump: step === 1,
  }));
  expect(frames[28]?.action).toBe("STAND");
  expect(frames[28]?.ground).toBe(height);
  expect(frames.at(-1)?.shown.y).toBe(0);
  expect(frames.at(-1)?.ground).toBe(0);
});

test("a pawn that only stands is passed on without any change", () => {
  const moment: Moment = {
    ...{ phase: "EXPLAINING", startsIn: 3, step: 0, seenStep: 0, winners: [] },
    pawns: [onRamp],
  };
  expect(new Footing().follow(moment)).toBe(moment);
});
