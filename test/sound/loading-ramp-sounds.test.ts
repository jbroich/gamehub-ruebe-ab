import { expect, test } from "vitest";
import { createLoadingRampSounds } from "../../src/client/minigames/loading-ramp/sounds.ts";
import {
  createLoadingRampPawns,
  frontZ,
  type Haul,
  loadingRamp,
  type LoadingRampDetails,
  Ramp,
} from "../../src/shared/minigames/loading-ramp.ts";
import type { Pawn } from "../../src/shared/movement.ts";
import { listenToGame } from "./listen-to-game.ts";

const quiet: LoadingRampDetails = {
  figureCount: 4,
  hauls: [],
  falls: [0, 0, 0, 0],
  fellAt: [0, 0, 0, 0],
};
const leave: Haul = { kind: "LEAVE", bay: 1, step: 150 };

function open(changes: Partial<LoadingRampDetails> = {}) {
  const ramp = new Ramp({ ...quiet, ...changes });
  const pawns = createLoadingRampPawns(4);
  const show = listenToGame(createLoadingRampSounds(ramp), pawns);
  const put = (changes: Partial<Pawn>) =>
    pawns.map((pawn, at) => (at === 0 ? { ...pawn, ...changes } : pawn));
  return { ramp, show, put };
}

test("a truck backs up, waits, and sets off with a roar", () => {
  const { show } = open({ hauls: [leave] });
  const backing: number[] = [];
  const roars: number[] = [];
  for (
    let step = leave.step - loadingRamp.announcedSteps;
    step < leave.step + 60;
    step++
  ) {
    const { names, loops } = show({ step });
    if (loops.length > 0) backing.push(step);
    if (names.includes("Rampensau truck sets off")) roars.push(step);
  }
  expect(roars).toEqual([leave.step]);
  expect(backing.length).toBeGreaterThan(20);
  // Below the platform, it stands still.
  expect(Math.max(...backing)).toBeLessThan(leave.step - 20);
});

test("whoever falls in front of a truck lands on its roof", () => {
  const { ramp, show, put } = open({ hauls: [leave] });
  const x = ramp.findBayX(leave.bay);
  const listen = (place: Partial<Pawn>) => {
    show({ step: 140, pawns: put({ ...place, y: 0 }) });
    return show({ step: 141, pawns: put({ ...place, y: -0.1 }) }).names;
  };
  const roof = ["Rampensau roof of a cab"];
  expect(listen({ x, z: frontZ + 0.3 })).toEqual(roof);
  expect(listen({ x: ramp.findBayX(3), z: frontZ + 0.3 })).toEqual([]);
  // Through a gap between two platforms, there is only the ground.
  expect(listen({ x, z: 0 })).toEqual([]);
});

test("whoever comes back opens a gate", () => {
  const { show, put } = open();
  show({ step: 10, pawns: put({ y: -15 }) });
  expect(show({ step: 11, pawns: put({ y: 0 }) }).names).toEqual([
    "Rampensau gate",
  ]);
  expect(show({ step: 12, pawns: put({ y: 0 }) }).names).toEqual([]);
});

test("a new leader is announced, but not that there is none", () => {
  const { ramp, show } = open();
  const score = (step: number, ...falls: number[]) => {
    ramp.details = { ...quiet, falls };
    return show({ step }).names;
  };
  expect(score(10, 0, 1, 1, 1)).toEqual(["Rampensau new leader"]);
  expect(score(11, 1, 2, 2, 2)).toEqual([]);
  expect(score(12, 2, 2, 2, 2)).toEqual([]);
  expect(score(13, 3, 2, 3, 3)).toEqual(["Rampensau new leader"]);
});
