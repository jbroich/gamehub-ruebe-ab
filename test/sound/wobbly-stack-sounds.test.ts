import { expect, test } from "vitest";
import { createWobblyStackSounds } from "../../src/client/minigames/wobbly-stack/sounds.ts";
import { scary } from "../../src/client/minigames/wobbly-stack/stack-view.ts";
import { findStrain } from "../../src/shared/minigames/barrel-stack.ts";
import {
  Course,
  createDuelists,
  pullLock,
  wobblyStack as rules,
  type WobblyStackDetails,
} from "../../src/shared/minigames/wobbly-stack.ts";
import { listenToGame } from "./listen-to-game.ts";

/** Mia pulls the one above, and Jonas the only other one that holds it. */
const tipping: WobblyStackDetails = {
  stacks: [{ missing: [], beginner: 0 }],
  pulls: [
    { step: 20, slot: 10 },
    { step: 60, slot: 9 },
  ],
};
/** Everything rests on the lowest board, and Jonas takes the best barrel. */
const snapping: WobblyStackDetails = {
  stacks: [{ missing: [8], beginner: 1 }],
  pulls: [{ step: 20, slot: 1 }],
};

/** Everything that is heard until this step, two frames for each of them. */
function listenTo(details: WobblyStackDetails, until: number) {
  const course = new Course(details);
  const show = listenToGame(createWobblyStackSounds(course), createDuelists());
  const heard: { name: string; step: number }[] = [];
  const creaks: number[] = [];
  for (let step = 1; step <= until; step += 0.5) {
    const { names, loops } = show({ step });
    heard.push(...names.map((name) => ({ name, step })));
    if (loops.length > 0) creaks.push(step);
  }
  const stepsOf = (name: string) =>
    heard.filter((one) => one.name === name).map(({ step }) => step);
  return { course, heard, creaks, stepsOf };
}

test("a barrel is heard when it is pulled, and when it hits the floor", () => {
  const { stepsOf } = listenTo(tipping, 59);
  expect(stepsOf("Wackelstapel pull")).toEqual([20]);
  const [landing = 0, ...others] = stepsOf("barrel lands");
  expect(others).toEqual([]);
  // It comes from the top, so it takes a moment.
  expect(landing).toBeGreaterThan(20 + rules.pullSteps + 10);
  expect(landing).toBeLessThan(20 + rules.pullSteps + 25);
});

test("the wood creaks as long as it looks like it", () => {
  const { course, creaks, stepsOf } = listenTo(tipping, 300);
  const [fallsAt = Infinity] = stepsOf("Wackelstapel tips over");
  for (let step = 1; step < fallsAt; step++) {
    const isScary = findStrain(course.at(step).stack) > scary;
    expect(creaks.includes(step), `in step ${step}`).toBe(isScary);
  }
  expect(creaks.some((step) => step >= fallsAt)).toBe(false);
});

test("a stack that falls does so only once, with all of its eggs", () => {
  const { course, heard, stepsOf } = listenTo(tipping, 300);
  const [fallsAt, ...others] = stepsOf("Wackelstapel tips over");
  expect(others).toEqual([]);
  expect(fallsAt).toBe(course.at(100).since);
  expect(stepsOf("Wackelstapel egg")).toHaveLength(5);
  expect(stepsOf("Wackelstapel board lands").length).toBeGreaterThan(0);
  expect(heard.some(({ name }) => name === "Wackelstapel board snaps")).toBe(
    false,
  );
});

test("a board that snaps does not sound like a stack that tips over", () => {
  const { stepsOf } = listenTo(snapping, 300);
  expect(stepsOf("Wackelstapel board snaps")).toHaveLength(1);
  expect(stepsOf("Wackelstapel tips over")).toEqual([]);
});

test("the own pull is heard at once, and not again when it is confirmed", () => {
  const course = new Course({
    stacks: [{ missing: [], beginner: 0 }],
    pulls: [],
  });
  const [mia, jonas] = createDuelists();
  if (!mia || !jonas) throw new Error("Somebody is missing");
  const show = listenToGame(createWobblyStackSounds(course), [mia, jonas]);
  show({ step: 30 });
  const pulling = [{ ...mia, staggerSteps: pullLock - 1 }, jonas];
  const { names } = show({ step: 31, pawns: pulling });
  expect(names).toEqual(["Wackelstapel pull"]);
  course.learn([{ step: 30, slot: mia.hand?.slot ?? 9 }]);
  for (let step = 32; step < 36; step++) {
    expect(show({ step }).names).toEqual([]);
  }
});

test("everybody hears how the rope goes around another barrel", () => {
  const course = new Course({
    stacks: [{ missing: [], beginner: 0 }],
    pulls: [],
  });
  const [mia, jonas] = createDuelists();
  if (!mia?.hand || !jonas?.hand) throw new Error("Somebody is missing");
  const show = listenToGame(createWobblyStackSounds(course), [mia, jonas], 1);
  show({ step: 30 });
  const other = { ...mia, hand: { ...mia.hand, slot: 10 } };
  const { names } = show({ step: 31, pawns: [other, jonas] });
  expect(names).toEqual(["Wackelstapel choice"]);
  // Whoever does not have the turn does not move anything.
  const waiting = { ...jonas, hand: { ...jonas.hand, slot: 4 } };
  expect(show({ step: 32, pawns: [other, waiting] }).names).toEqual([]);
});
