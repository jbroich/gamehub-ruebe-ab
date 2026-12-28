import { expect, test } from "vitest";
import {
  type Action,
  jumpSeconds,
  staggerSeconds,
} from "../../src/client/scene/figures/animation.ts";
import { figureDesigns } from "../../src/client/scene/figures/cast.ts";
import { Figure } from "../../src/client/scene/figures/figure.ts";
import {
  actionOf,
  followPawn,
  headingOf,
  secondsOf,
} from "../../src/client/scene/figures/follow-pawn.ts";
import { Footing } from "../../src/client/scene/minigame/footing.ts";
import type { Moment } from "../../src/client/minigames/moment.ts";
import {
  type Arena,
  createPawn,
  hitStopSteps,
  idle,
  type Input,
  movePawns,
  type Pawn,
  stepsPerSecond,
} from "../../src/shared/movement.ts";

const plane: Arena = { halfWidth: 20, halfDepth: 20, edge: "WALL" };

/** Moves pawns and returns all their states, one list per step. */
function play(
  pawns: Pawn[],
  steps: number,
  inputsAt: (step: number) => Input[],
  arena = plane,
): Pawn[][] {
  const states: Pawn[][] = [];
  let now = pawns;
  for (let step = 0; step < steps; step++) {
    now = movePawns(now, inputsAt(step), arena);
    states.push(now);
  }
  return states;
}

/** The same pawn step by step, as a scene shows it. */
function show(pawns: readonly (Pawn | undefined)[]): Pawn[] {
  const footing = new Footing();
  return pawns.flatMap((pawn, step) => {
    const moment: Moment = {
      ...{ phase: "PLAYING", startsIn: 0, winners: [] },
      ...{ step, seenStep: step, pawns: pawn ? [pawn] : [] },
    };
    return footing.follow(moment).pawns;
  });
}

/** Leaves out repetitions. */
function storyOf(pawns: readonly (Pawn | undefined)[]): Action[] {
  const story = show(pawns).map(actionOf);
  return story.filter((action, index) => action !== story[index - 1]);
}

test("a pawn starts, runs and stops", () => {
  const states = play([createPawn(0, 0)], 30, (step) => [
    { ...idle, x: step < 15 ? 1 : 0 },
  ]);
  const story = storyOf(states.map(([pawn]) => pawn));
  expect(story).toEqual(["WALK", "RUN", "WALK", "STAND"]);
  const running = states[10]?.[0];
  expect(running && headingOf(running)).toBeCloseTo(Math.PI / 2);
});

test("whoever looks to the side can turn the face to the camera", () => {
  const figure = new Figure(figureDesigns.KNARZ);
  const lookTo = (angle: number, turnToCamera: number) => {
    const [facingX, facingZ] = [Math.sin(angle), Math.cos(angle)];
    followPawn(figure, { ...createPawn(0, 0), facingX, facingZ }, turnToCamera);
    return figure.heading;
  };
  const side = Math.PI / 2;
  expect(lookTo(side, 0)).toBeCloseTo(side);
  expect(lookTo(side, 0.6)).toBeCloseTo(side - 0.6);
  expect(lookTo(-side, 0.6)).toBeCloseTo(0.6 - side);
  // Straight ahead and straight away, there is nothing to turn.
  expect(lookTo(0, 0.6)).toBeCloseTo(0);
  expect(Math.abs(lookTo(Math.PI, 0.6))).toBeCloseTo(Math.PI);
  // Whoever turns around never jumps from one side to the other.
  let previous = lookTo(-3, 0.6);
  for (let angle = -3; angle < 3; angle += 0.05) {
    const heading = lookTo(angle, 0.6);
    expect(Math.abs(heading - previous)).toBeLessThan(0.1);
    previous = heading;
  }
});

test("the jump of a figure lasts exactly as long as the one of its pawn", () => {
  const states = play([createPawn(0, 0)], 30, (step) => [
    { ...idle, jump: step === 0 },
  ]);
  const pawns = show(states.map(([pawn]) => pawn));
  expect(storyOf(pawns)).toEqual(["JUMP", "STAND"]);
  const inAir = pawns.filter((pawn) => actionOf(pawn) === "JUMP");
  inAir.forEach((pawn, step) => {
    expect(secondsOf(pawn, "JUMP")).toBeCloseTo((step + 1) / stepsPerSecond, 2);
  });
  // The next step after the last one in the air is on the ground.
  const landsAfter = (inAir.length + 1) / stepsPerSecond;
  expect(landsAfter).toBeCloseTo(jumpSeconds, 2);
});

test("one shoves, the other one staggers, and both recover", () => {
  const facing = { ...createPawn(0, 0), facingX: 1, facingZ: 0 };
  const states = play([facing, createPawn(1.2, 0)], 40, (step) => [
    { ...idle, shove: step === 2 },
    idle,
  ]);
  expect(storyOf(states.map(([pawn]) => pawn))).toEqual([
    "STAND",
    "SHOVE",
    "STAND",
  ]);
  const shoved = states.map(([, pawn]) => pawn as Pawn);
  expect(storyOf(shoved).slice(0, 2)).toEqual(["STAND", "STAGGER"]);
  expect(storyOf(shoved).at(-1)).toBe("STAND");
  const staggering = shoved.filter((pawn) => actionOf(pawn) === "STAGGER");
  const stopSeconds = hitStopSteps / stepsPerSecond;
  expect(staggering.length / stepsPerSecond).toBeCloseTo(
    stopSeconds + staggerSeconds,
  );
  const seconds = staggering.map((pawn) => secondsOf(pawn, "STAGGER"));
  expect(seconds[0]).toBeCloseTo(0);
  expect(seconds.at(-1)).toBeCloseTo(staggerSeconds - 1 / stepsPerSecond);
});

test("whoever runs over the edge falls", () => {
  const states = play([createPawn(1.5, 0)], 30, () => [{ ...idle, x: 1 }], {
    halfWidth: 2,
    halfDepth: 2,
    edge: "DROP",
  });
  expect(storyOf(states.map(([pawn]) => pawn))).toEqual([
    "WALK",
    "RUN",
    "FALL",
  ]);
});

test("a figure goes where its pawn goes and knows where a push comes from", () => {
  const figure = new Figure(figureDesigns.ZUNDER);
  const pawn: Pawn = {
    ...createPawn(2, 3),
    y: 0.5,
    velocityX: 0,
    velocityZ: -6,
    staggerSteps: 6,
  };
  followPawn(figure, pawn);
  expect(figure.position.toArray()).toEqual([2, 0.5, 3]);
  expect(figure.action).toBe("STAGGER");
  expect(figure.actionSeconds).toBeCloseTo(0.2);
  expect(figure.heading).toBe(0);
  // It looks south and flies north.
  expect(Math.cos(figure.course)).toBeCloseTo(-1);
});

test("the time of a figure runs evenly between two steps of its pawn", () => {
  const states = play([createPawn(0, 0)], 17, (step) => [
    { ...idle, jump: step === 0 },
  ]);
  const figure = new Figure(figureDesigns.BARON);
  let before = -1;
  for (const pawn of show(states.map(([one]) => one)).slice(0, 16)) {
    // Four frames for every step, and the pawn only changes with the first.
    for (let frame = 0; frame < 4; frame++) {
      followPawn(figure, pawn);
      expect(figure.actionSeconds).toBeGreaterThan(before);
      before = figure.actionSeconds;
      figure.advance(1 / stepsPerSecond / 4, false);
    }
  }
  expect(before).toBeCloseTo(jumpSeconds, 1);
});
