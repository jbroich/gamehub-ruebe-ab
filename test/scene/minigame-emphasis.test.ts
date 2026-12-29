import { Group, type Object3D } from "three";
import { expect, test } from "vitest";
import { Baker } from "../../src/client/scene/ink/baker.ts";
import { cel } from "../../src/client/scene/ink/paint.ts";
import {
  addGroup,
  addPart,
  addThing,
  type Part,
} from "../../src/client/scene/ink/parts.ts";
import {
  createTone,
  emphasis,
  emphasizeField,
  giveTone,
} from "../../src/client/scene/minigame/emphasis.ts";
import { createBlock } from "../../src/client/scene/shapes/geometries.ts";

const surroundings = createTone("surroundings", "#336699");
const setting = createTone("setting", "#996633");

function addBlock(parent: Object3D, x: number): Part {
  const part = addPart(parent, createBlock(1, 1, 1), cel("#ff0000"), [x, 0, 0]);
  part.updateWorldMatrix(true, false);
  return part;
}

test("only what is outside of the field steps back", () => {
  const toneOf = emphasizeField(new Baker(), {
    isInField: ({ x }) => Math.abs(x) < 5,
    surroundings,
  });
  const yard = new Group();
  expect(toneOf(addBlock(yard, 4))).toBeUndefined();
  expect(toneOf(addBlock(yard, 6))).toBe(surroundings);
  // Some are built around the origin, and their group is where they belong.
  expect(toneOf(addBlock(addGroup(yard, [9, 0, 0]), 0))).toBe(surroundings);
  // Others have their shape far away from their origin.
  const shape = createBlock(1, 1, 1).translate(9, 0, 0);
  expect(toneOf(addPart(yard, shape, cel("#ff0000")))).toBe(surroundings);
});

test("whatever has a tone of its own keeps it, wherever it is", () => {
  const toneOf = emphasizeField(new Baker(), {
    isInField: ({ x }) => Math.abs(x) < 5,
    surroundings,
  });
  const goal = giveTone(new Group(), "NONE");
  expect(toneOf(addBlock(goal, 9))).toBeUndefined();
  // The closest one counts.
  const fence = giveTone(addGroup(goal), setting);
  expect(toneOf(addBlock(fence, 0))).toBe(setting);
  const door = giveTone(addBlock(fence, 0), "NONE");
  expect(toneOf(door)).toBeUndefined();
});

test("without a field, only what has a tone steps back", () => {
  const toneOf = emphasizeField(new Baker());
  expect(toneOf(addBlock(new Group(), 100))).toBeUndefined();
  const wall = giveTone(new Group(), surroundings);
  expect(toneOf(addBlock(wall, 0))).toBe(surroundings);
});

test("the surroundings step back further than what belongs to the field", () => {
  expect(emphasis.surroundings.strength).toBeGreaterThan(
    emphasis.setting.strength,
  );
  expect(emphasis.surroundings.strokes).toBeLessThan(emphasis.setting.strokes);
});

test("the quiet numbers are reserved before the first thing gets one", () => {
  const baker = new Baker();
  const toneOf = emphasizeField(baker);
  const root = new Group();
  addPart(addThing(root), createBlock(1, 1, 1), cel("#ffffff"));
  baker.bake(root, { toneOf });
  // It has no tone, so its outline is as thick as ever.
  expect(baker.latestNumber).toBeGreaterThan(baker.quietThings);
  expect(baker.quietThings).toBeGreaterThan(0);
  expect(() => emphasizeField(baker)).toThrow();
});
