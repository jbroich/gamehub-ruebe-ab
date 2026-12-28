import { Group } from "three";
import { expect, test } from "vitest";
import {
  Baker,
  type Batch,
  outstandingThing,
} from "../../src/client/scene/ink/baker.ts";
import { Jointed } from "../../src/client/scene/ink/joints.ts";
import { cel, flat, light } from "../../src/client/scene/ink/paint.ts";
import {
  addDecal,
  addPart,
  addThing,
} from "../../src/client/scene/ink/parts.ts";
import {
  createBox,
  createPanel,
} from "../../src/client/scene/shapes/geometries.ts";

const red = cel("#ff0000");
const cube = createBox(1, 1, 1, 0.01);

/** The different values that the points of a batch have at this place. */
function numbersIn({ geometry }: Batch, place: number): number[] {
  const { array } = geometry.getAttribute("inkNumbers");
  return [...new Set([...array].filter((_, index) => index % 4 === place))];
}

const thingNumbersIn = (batch: Batch) => numbersIn(batch, 2);

test("the parts of one thing share its number, other things have their own", () => {
  const root = new Group();
  const crate = addThing(root);
  addPart(crate, cube, red);
  addPart(crate, cube, cel("#00ff00"), [1, 0, 0]);
  addPart(addThing(root), cube, red);
  addPart(root, cube, red);

  const [batch, ...others] = new Baker().bake(root);
  expect(others).toEqual([]);
  expect(thingNumbersIn(batch as Batch)).toEqual([1, 2, 3]);
  // Each of the four parts is recognizable, for the thin lines.
  expect(numbersIn(batch as Batch, 1)).toHaveLength(4);
});

test("a baker never gives a number twice", () => {
  const baker = new Baker();
  const numbers = [new Group(), new Group()].map((root) => {
    addPart(root, cube, red);
    return baker.bake(root).flatMap(thingNumbersIn);
  });
  expect(numbers).toEqual([[1], [2]]);
});

test("each part says how strong its strokes are", () => {
  const root = new Group();
  addPart(root, cube, red);
  addPart(root, cube, red).strokes = 0.5;
  addPart(root, cube, red).strokes = 0;
  const [batch] = new Baker().bake(root);
  expect(numbersIn(batch as Batch, 3)).toEqual([255, 128, 0]);
});

test("decals do not count as things and cast no shadow", () => {
  const root = new Group();
  addDecal(addThing(root), createPanel(1, 1), flat("#ffffff"));
  const baker = new Baker();
  const [batch] = baker.bake(root);
  expect(batch).toMatchObject({ isDecal: true, castsShadow: false });
  expect(baker.thingCount).toBe(0);
});

test("only the same kind of paint ends up in one batch", () => {
  const root = new Group();
  const glass = flat("#ffffff", { opacity: 0.5 });
  addPart(root, cube, red);
  addPart(root, cube, cel("#0000ff"));
  addPart(root, cube, flat("#ff0000"));
  // Transparent parts have to be sorted, even if they look the same.
  addDecal(root, createPanel(1, 1), glass);
  addDecal(root, createPanel(1, 1), glass);
  expect(new Baker().bake(root)).toHaveLength(4);
});

test("batches are relative to their root and leave out what moves", () => {
  const root = new Group();
  root.position.set(5, 0, 0);
  addPart(root, cube, red, [2, 0, 0]);
  const flames = new Group();
  addPart(flames, cube, red, [100, 0, 0]);
  root.add(flames);

  const [batch] = new Baker().bake(root, { without: [flames] });
  batch?.geometry.computeBoundingBox();
  expect(batch?.geometry.boundingBox?.min.x).toBeCloseTo(1.5);
  expect(batch?.geometry.boundingBox?.max.x).toBeCloseTo(2.5);
});

test("points know their joints, with coordinates relative to the root", () => {
  const root = new Group();
  root.position.set(0, 7, 0);
  const arm = new Jointed(({ y }) =>
    y > 0
      ? [
          [3, 0.25],
          [4, 0.75],
        ]
      : [[3, 1]],
  );
  root.add(arm);
  addPart(arm, cube, red);
  addPart(root, cube, red);

  const batches = new Baker().bake(root);
  // What stands still does not need the more expensive shader.
  expect(batches.map(({ isJointed }) => isJointed)).toEqual([true, false]);
  const { geometry } = batches[0] as Batch;
  const [joints, shares] = ["skinIndex", "skinWeight"].map((name) =>
    geometry.getAttribute(name),
  );
  const position = geometry.getAttribute("position");
  for (let point = 0; point < position.count; point++) {
    const isUpper = position.getY(point) > 0;
    expect(joints?.getX(point)).toBe(3);
    expect(shares?.getX(point)).toBe(isUpper ? 0.25 : 1);
    expect(shares?.getY(point)).toBe(isUpper ? 0.75 : 0);
  }
  expect(batches[1]?.geometry.hasAttribute("skinIndex")).toBe(false);
});

test("whoever has to stand out has a number that nobody else ever gets", () => {
  const baker = new Baker();
  const crowd = new Group();
  for (let count = 0; count < 600; count++) addPart(crowd, cube, red);
  const own = addThing(crowd);
  addPart(own, cube, red);
  addPart(own, cube, red, [1, 0, 0]);
  crowd.remove(own);

  const everybodyElse = baker.bake(crowd).flatMap(thingNumbersIn);
  expect(everybodyElse).not.toContain(outstandingThing);
  const [batch] = baker.bake(own, { isOutstanding: true });
  expect(thingNumbersIn(batch as Batch)).toEqual([outstandingThing]);
});

test("lights of any color and strength are drawn together, but not with paint", () => {
  const root = new Group();
  const pool = createPanel(1, 1);
  addDecal(root, pool, light("#ffff00", 0.5));
  addDecal(root, pool, light("#00ffff", 0.2));
  addDecal(root, pool, flat("#ffff00"));

  const batches = new Baker().bake(root);
  expect(batches.map(({ paint }) => paint.isLight)).toEqual([true, false]);
});
