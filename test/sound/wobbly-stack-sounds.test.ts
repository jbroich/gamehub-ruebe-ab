import { expect, test } from "vitest";
import { createWobblyStackSounds } from "../../src/client/minigames/wobbly-stack/sounds.ts";
import {
  Course,
  createDuelists,
  pullLock,
  wobblyStack as rules,
  type WobblyStackDetails,
} from "../../src/shared/minigames/wobbly-stack.ts";
import { listenToGame } from "./listen-to-game.ts";

/** Mia takes the middle of the top layer, and Jonas one of the two others. */
const tipping: WobblyStackDetails = {
  stacks: [{ missing: [], beginner: 0 }],
  pulls: [
    { step: 20, slot: 10 },
    { step: 60, slot: 11 },
  ],
};
/** Jonas finds nothing but red, and takes the last barrel at the bottom. */
const crashing: WobblyStackDetails = {
  stacks: [{ missing: [0, 2, 4, 7, 10], beginner: 1 }],
  pulls: [{ step: 40, slot: 1 }],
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
  return { course, creaks, stepsOf };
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

test("the wood creaks while it wobbles, and as long as there is no hope", () => {
  const { creaks } = listenTo(tipping, 300);
  expect(creaks[0]).toBe(20 + rules.pullSteps);
  expect(creaks.at(-1)).toBeLessThan(20 + rules.pullSteps + 25);
  const doomed = listenTo(crashing, 300).creaks;
  expect(doomed[0]).toBe(1);
  expect(doomed.at(-1)).toBeLessThan(40);
});

test("a board complains once there is only one way left to carry it", () => {
  const snapsOf = (slot: number) => {
    const pulls = [{ step: 20, slot }];
    return listenTo({ ...tipping, pulls }, 60).stepsOf(
      "Wackelstapel board snaps",
    );
  };
  expect(snapsOf(10)).toEqual([20 + rules.pullSteps]);
  expect(snapsOf(9)).toEqual([]);
});

test("a stack that falls does so only once, with all of its eggs", () => {
  const { course, stepsOf } = listenTo(tipping, 300);
  const [fallsAt, ...others] = stepsOf("Wackelstapel tips over");
  expect(others).toEqual([]);
  expect(fallsAt).toBe(course.at(100).since);
  expect(stepsOf("Wackelstapel egg")).toHaveLength(5);
  expect(stepsOf("Wackelstapel board lands").length).toBeGreaterThan(0);
});

test("a stack with nothing below it does not sound like one that tips", () => {
  const { stepsOf } = listenTo(crashing, 300);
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
