import { expect, test } from "vitest";
import { findLooks } from "../../../src/client/scene/board/looks.ts";
import {
  arrangeDice,
  arrangeFigures,
  type Offset,
} from "../../../src/client/scene/board/placement.ts";
import { district } from "../../../src/shared/map.ts";

/** Two of them look alike, as long as not everybody has a model. */
const looks = findLooks([0, 1, 2, 3, 4, 5]);
const numbers = looks.map((_, figure) => figure);
/** Every group that could stand on the same pad, by the numbers in it. */
const groups = Array.from({ length: 2 ** looks.length }, (_, bits) =>
  numbers.filter((figure) => bits & (1 << figure)),
).filter(({ length }) => length > 1);

const street = 5;
const elsewhere = 60;

/** Where a group stands together, while everybody else is somewhere else. */
function arrange(group: readonly number[], pad = street) {
  const pads = numbers.map((figure) =>
    group.includes(figure) ? pad : elsewhere + figure,
  );
  const offsets = arrangeFigures(pads, looks);
  return { pads, offsets, places: group.map((figure) => at(offsets, figure)) };
}

function at(offsets: readonly Offset[], figure: number): Offset {
  const offset = offsets[figure];
  if (!offset) throw new Error(`Nobody placed figure ${figure}`);
  return offset;
}

test("whoever is alone stands in the middle of the pad", () => {
  const { offsets } = arrange([1, 2]);
  expect(at(offsets, 0)).toEqual({ x: 0, y: 0, z: 0 });
});

test.each(groups.map((group) => [group]))(
  "in the group %j, everybody has a place of their own",
  (group) => {
    const { places, offsets } = arrange(group);
    for (const [index, one] of group.entries()) {
      for (const other of group.slice(index + 1)) {
        const [first, second] = [at(offsets, one), at(offsets, other)];
        const across = Math.abs(first.x - second.x);
        const along = Math.abs(first.z - second.z);
        // Whoever stands behind somebody else must not stand right behind them,
        // unless there is a whole row in between.
        expect(across > 0.25 || along > 1.5, `${one} and ${other}`).toBe(true);
        if (along < 0.1) expect(across).toBeGreaterThan(0.75);
      }
    }
    // Nobody stands on the next pad, which is 1.65 meters away.
    for (const { x, z } of places) expect(Math.hypot(x, z)).toBeLessThan(2.1);
  },
);

test("the small ones stand in front of the tall ones", () => {
  const { offsets } = arrange(numbers);
  const front = Math.max(...offsets.map(({ z }) => z));
  const smallest = Math.min(...looks.map(({ height }) => height));
  const inFront = numbers.filter((figure) => at(offsets, figure).z === front);
  expect(inFront.map((figure) => looks[figure]?.height)).toContain(smallest);
});

test("the order of arrival changes nothing", () => {
  const { pads, offsets } = arrange(numbers);
  expect(arrangeFigures([...pads], looks)).toEqual(offsets);
});

test("on a bridge, nobody stands in the railing", () => {
  const bridge = district.findIndex(({ area }) => area === "CANAL");
  for (const pair of groups.filter(({ length }) => length === 2)) {
    for (const { x } of arrange(pair, bridge).places) {
      expect(Math.abs(x)).toBeLessThan(0.6);
    }
  }
});

test.each(groups.map((group) => [group]))(
  "the dice of the group %j lie next to each other",
  (group) => {
    const { pads, offsets } = arrange(group);
    const dice = arrangeDice(pads, offsets);
    const places = group
      .map((figure) => at(dice, figure))
      .sort((one, other) => one.x - other.x);
    for (const [index, die] of places.slice(1).entries()) {
      expect(die.x - (places[index]?.x ?? 0)).toBeGreaterThan(0.72);
    }
    // In front of the feet of everybody
    const front = Math.max(...group.map((figure) => at(offsets, figure).z));
    for (const { z } of places) expect(z).toBeGreaterThan(front);
  },
);

test("no die falls off a container, a ramp or a bridge", () => {
  for (const [pad, { y, area }] of district.entries()) {
    if (y < 0.5 && area !== "CANAL") continue;
    const [die] = arrangeDice([pad], [{ x: 0, y: 0, z: 0 }]);
    expect(Math.hypot(die?.x ?? 9, die?.z ?? 9)).toBeLessThan(0.75);
  }
});
