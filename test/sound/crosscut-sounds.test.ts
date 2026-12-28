import { expect, test } from "vitest";
import { createCrosscutSounds } from "../../src/client/minigames/crosscut/sounds.ts";
import {
  createCrosscutRules,
  crosscut,
  findCrew,
  readSaw,
} from "../../src/shared/minigames/crosscut.ts";
import { idle } from "../../src/shared/movement.ts";
import { listenToGame } from "./listen-to-game.ts";

/** Plays by the real rules, and hears every step of it. */
function startShift(figureCount = 4, own = 0) {
  const rules = createCrosscutRules({ figureCount, random: () => 0 });
  const crews = [0, 1].map((team) => findCrew(team, figureCount));
  const show = listenToGame(createCrosscutSounds(crews), rules.pawns, own);
  const names: string[] = [];
  let { pawns } = rules;
  let step = 0;
  const saw = () => readSaw(pawns, findCrew(0, figureCount));
  /** Those who hold the key, by position. */
  const pass = (...holding: number[]) => {
    step++;
    const inputs = pawns.map((_, position) => ({
      ...idle,
      jump: holding.includes(position),
    }));
    pawns = rules.step(pawns, inputs, step);
    const heard = show({ step, seenStep: step, pawns });
    names.push(...heard.names);
    return heard;
  };
  return {
    rules,
    names,
    saw,
    pass,
    /** Pulls until the blade is there. */
    pull(position: number) {
      const side = position === 0 ? -1 : 1;
      while (saw().blade !== side) pass(position);
    },
    countOf: (name: string) =>
      names.filter((other) => other === `Baumsäge ${name}`).length,
  };
}

test("every stroke bites once, and good ones make the blade sing", () => {
  const { pull, countOf } = startShift();
  for (let count = 0; count < 3; count++) {
    pull(0);
    pull(1);
  }
  expect(countOf("teeth bite")).toBe(6);
  expect(countOf("clean handover")).toBe(6);
});

test("whoever takes over late or too early hears no song", () => {
  const { pull, pass, saw, countOf } = startShift();
  pull(0);
  const sung = countOf("clean handover");
  const rest = () => {
    for (let count = 0; count < 12; count++) pass();
  };
  rest();
  pull(1);
  expect(countOf("clean handover")).toBe(sung);
  rest();
  // Not even half of the way
  while (saw().blade > 0.3) pass(0);
  pull(1);
  expect(countOf("clean handover")).toBe(sung);
});

test("the saw sounds as fast as it is, and different to each side", () => {
  const { pull, pass, saw } = startShift();
  const readLoop = (position?: number) => {
    const { kept } = pass(...(position === undefined ? [] : [position]));
    return kept.find(({ options }) => options.voice === 0)?.options;
  };
  readLoop(0);
  const slow = readLoop(0);
  const fast = readLoop(0);
  expect(fast?.pitch).toBeGreaterThan(slow?.pitch ?? Infinity);
  pull(0);
  expect(saw().speed).toBe(0);
  expect(readLoop()?.volume).toBe(0);
  for (let count = 0; count < 2; count++) readLoop(1);
  expect(readLoop(1)?.pitch).toBeLessThan(fast?.pitch ?? 0);
});

test("a blade bends before it jams, and everybody hears when it is free", () => {
  const { pass, saw, countOf } = startShift();
  let bentSteps = 0;
  while (saw().jamSteps === 0) {
    const { loops } = pass(0, 1);
    if (loops.includes("Baumsäge blade bends")) bentSteps++;
  }
  expect(bentSteps).toBeGreaterThan(2);
  expect(countOf("blade jams")).toBe(1);
  expect(countOf("blade is free")).toBe(0);
  while (saw().jamSteps > 0) {
    expect(pass(0, 1).loops).not.toContain("Baumsäge blade bends");
  }
  expect(countOf("blade jams")).toBe(1);
  expect(countOf("blade is free")).toBe(1);
});

test("the wedge sounds different from the blade", () => {
  const { pass, pull, countOf } = startShift(6);
  const jump = () => {
    pass(1);
    for (let count = 0; count < 25; count++) pass();
  };
  for (let count = 0; count < 3; count++) {
    pull(0);
    pull(2);
  }
  jump();
  expect([countOf("wedge"), countOf("boots on the blade")]).toEqual([1, 0]);
  // To the middle, and then nobody moves it anymore.
  for (let count = 0; count < 5; count++) pass(0);
  for (let count = 0; count < 12; count++) pass();
  jump();
  expect([countOf("wedge"), countOf("boots on the blade")]).toEqual([1, 1]);
});

test("a pumpkin creaks more and more often, and falls apart once", () => {
  const { rules, pull, pass, countOf } = startShift();
  for (let count = 0; count < 20; count++) {
    pull(0);
    pull(1);
  }
  const early = countOf("pumpkin creaks");
  expect(early).toBeGreaterThan(0);
  expect(countOf("pumpkin falls apart")).toBe(0);
  let position = 0;
  for (let step = 0; step < crosscut.duration && !rules.isOver; step++) {
    if (pass(position).kept[0]?.options.volume === 0) position = 1 - position;
  }
  expect(countOf("pumpkin creaks")).toBe(6);
  expect(countOf("pumpkin falls apart")).toBe(1);
  pass();
  expect(countOf("pumpkin falls apart")).toBe(1);
});

test("a guess that was wrong is not heard twice", () => {
  const { rules, pull, pass } = startShift();
  pull(0);
  const crews = [0, 1].map((team) => findCrew(team, 4));
  const show = listenToGame(createCrosscutSounds(crews), rules.pawns);
  const [still, pulling] = [pass().names, pass(1).names];
  expect(still).toEqual([]);
  expect(pulling).toContain("Baumsäge teeth bite");
  // The page shows the pull, takes it back, and shows it again.
  const [before, after] = [createStroke(0), createStroke(1)];
  show({ step: 50, pawns: before });
  const heard = [after, before, after].flatMap(
    (pawns, index) => show({ step: 51 + index, pawns }).names,
  );
  const bites = heard.filter((name) => name === "Baumsäge teeth bite");
  expect(bites).toHaveLength(1);
});

/** The first pull is over, and then the other one pulls for so many steps. */
function createStroke(steps: number) {
  const rules = createCrosscutRules({ figureCount: 4, random: () => 0 });
  let { pawns } = rules;
  const hold = (position: number) => {
    const inputs = pawns.map((_, index) => ({
      ...idle,
      jump: index === position,
    }));
    pawns = rules.step(pawns, inputs, 1);
  };
  while (readSaw(pawns, findCrew(0, 4)).blade > -1) hold(0);
  for (let count = 0; count < steps; count++) hold(1);
  return pawns;
}
