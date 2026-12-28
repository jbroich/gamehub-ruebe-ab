import { expect, test } from "vitest";
import { listPresses } from "../src/client/minigames/frame/demo-play.ts";
import { findKeyCaps } from "../src/client/minigames/frame/key-caps.ts";
import { Keys } from "../src/client/keyboard.ts";

const labelsOf = (text: string) =>
  findKeyCaps(text)?.groups.map(({ caps }) => caps.map(({ label }) => label));

test("finds the keys in what the games write about them", () => {
  expect(labelsOf("WASD oder Pfeile")).toEqual([
    ["W", "A", "S", "D"],
    ["↑", "←", "↓", "→"],
  ]);
  expect(labelsOf("A, D oder ←, →")).toEqual([
    ["A", "D"],
    ["←", "→"],
  ]);
  expect(labelsOf("S oder ↓")).toEqual([["S"], ["↓"]]);
  expect(labelsOf("Leertaste")).toEqual([["Leertaste"]]);
  expect(findKeyCaps("Leertaste halten")).toMatchObject({ manner: "halten" });
  expect(findKeyCaps("Gelber Griff")).toBeUndefined();
});

test("a drawn key lights up for the same input as the real one", () => {
  const codes: Record<string, string> = {
    ...{ W: "KeyW", A: "KeyA", S: "KeyS", D: "KeyD", J: "KeyJ" },
    ...{ "↑": "ArrowUp", "←": "ArrowLeft", "↓": "ArrowDown" },
    ...{ "→": "ArrowRight", Leertaste: "Space", Umschalt: "ShiftLeft" },
  };
  const texts = ["WASD oder Pfeile", "Leertaste", "Umschalt oder J"];
  const caps = texts.flatMap(
    (text) => findKeyCaps(text)?.groups.flatMap(({ caps }) => caps) ?? [],
  );
  expect(caps).toHaveLength(Object.keys(codes).length);
  for (const { label, press } of caps) {
    const keys = new Keys();
    keys.press(codes[label] ?? "", 0);
    expect(listPresses(keys.read()), label).toEqual([press]);
  }
});
