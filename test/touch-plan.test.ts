import { describe, expect, test } from "vitest";
import { Keys } from "../src/client/keyboard.ts";
import { findKeyHelp } from "../src/client/minigames/frame/Keyboard.tsx";
import { minigames as looks } from "../src/client/minigames/list.ts";
import type { KeyHelp } from "../src/client/minigames/minigame.ts";
import { codes, findDirections } from "../src/client/touch/directions.ts";
import {
  describeTouch,
  planThumbs,
  planTouch,
  type TouchPlan,
} from "../src/client/touch/touch-plan.ts";
import { minigames } from "../src/server/minigames/list.ts";

/** What is still easy to read on a round button. */
const longestWord = 11;
const longestLabel = 22;
/** Neither thumb finds more than that without looking. */
const mostPerThumb = 2;

/** Every set of keys that somebody plays with. */
const seats = minigames.flatMap(({ id, figureCounts }) => {
  const look = looks[id];
  const figureCount = Math.max(...figureCounts);
  if (!look?.demo) return [];
  const { details } = look.demo.start(figureCount, 0).rules;
  const { teams } = look.start(details, figureCount);
  return Array.from({ length: figureCount }, (_, position) => ({
    id,
    position,
    helps: findKeyHelp(look.keys, teams, position),
  }));
});

const pressesOf = (plan: TouchPlan) => {
  switch (plan.kind) {
    case "STICK":
      return ["UP", "LEFT", "DOWN", "RIGHT"];
    case "ROCKER":
      return plan.presses;
    case "BUTTON":
      return [plan.press];
  }
};

describe.each(seats)("$id, position $position", ({ helps }) => {
  const { left, right } = planThumbs(helps);

  test("everything can be done with two thumbs", () => {
    expect([...left, ...right]).toHaveLength(helps.length);
    expect(left.length).toBeLessThanOrEqual(mostPerThumb);
    expect(right.length).toBeLessThanOrEqual(mostPerThumb);
  });

  test("nothing is there twice", () => {
    const presses = [...left, ...right].flatMap(pressesOf);
    expect(new Set(presses).size).toBe(presses.length);
  });

  test("the labels fit on the buttons", () => {
    for (const plan of [...left, ...right]) {
      if (plan.kind !== "BUTTON") continue;
      expect(plan.label.length).toBeLessThanOrEqual(longestLabel);
      const words = plan.label.split(/[ -]/).map(({ length }) => length);
      expect(Math.max(...words), plan.label).toBeLessThanOrEqual(longestWord);
    }
  });
});

test("jumping is always in the corner, whatever comes first", () => {
  const jump: KeyHelp = { keys: "Leertaste", meaning: "springen, dann weg" };
  const shove: KeyHelp = { keys: "J oder Umschalt", meaning: "schubsen" };
  for (const helps of [
    [jump, shove],
    [shove, jump],
  ]) {
    expect(planThumbs(helps).right).toMatchObject([
      { press: "JUMP", label: "Springen" },
      { press: "SHOVE", label: "Schubsen" },
    ]);
  }
});

test("says in words where something is", () => {
  const describeKeys = (keys: string) =>
    describeTouch({ keys, meaning: "festhalten" });
  expect(describeKeys("WASD oder Pfeile")).toBe("Stick links");
  expect(describeKeys("A, D oder ←, →")).toBe("Pfeile links");
  expect(describeKeys("Leertaste halten")).toBe("Knopf „Festhalten“ halten");
});

test("keys that nobody knows stay on the keyboard", () => {
  expect(planTouch({ keys: "Zauberstab", meaning: "wedeln" })).toBe(undefined);
});

describe("the stick", () => {
  test("a thumb that only rests does nothing", () => {
    expect(findDirections(0, 0)).toEqual([]);
    expect(findDirections(0.2, -0.15)).toEqual([]);
  });

  test("knows eight directions", () => {
    expect(findDirections(1, 0.2)).toEqual(["RIGHT"]);
    expect(findDirections(0.7, 0.7)).toEqual(["RIGHT", "DOWN"]);
    expect(findDirections(-0.1, -0.6)).toEqual(["UP"]);
    expect(findDirections(-0.5, -0.6)).toEqual(["LEFT", "UP"]);
  });

  test("knows only four of them where two at once are wrong", () => {
    expect(findDirections(0.7, 0.6, true)).toEqual(["RIGHT"]);
    expect(findDirections(-0.5, -0.6, true)).toEqual(["UP"]);
  });
});

test("the games read the same as from a keyboard", () => {
  const read = (press: keyof typeof codes) => {
    const keys = new Keys();
    keys.press(codes[press], 0);
    return keys.read();
  };
  expect(read("UP")).toMatchObject({ x: 0, z: -1 });
  expect(read("LEFT")).toMatchObject({ x: -1, z: 0 });
  expect(read("DOWN")).toMatchObject({ x: 0, z: 1 });
  expect(read("RIGHT")).toMatchObject({ x: 1, z: 0 });
  expect(read("JUMP")).toMatchObject({ jump: true, shove: false });
  expect(read("SHOVE")).toMatchObject({ jump: false, shove: true });
});
