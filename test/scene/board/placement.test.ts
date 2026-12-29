import { describe, expect, test } from "vitest";
import {
  boardScale,
  findLooks,
} from "../../../src/client/scene/board/looks.ts";
import {
  alone,
  arrangeDice,
  arrangeFigures,
  type Offset,
} from "../../../src/client/scene/board/placement.ts";
import {
  groundHeight,
  padHeight,
  padRadius,
} from "../../../src/client/scene/district/pads.ts";
import { startReach } from "../../../src/client/scene/district/start-stage.ts";
import { district, startPad } from "../../../src/shared/map.ts";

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
        // Whoever stands behind somebody else must not stand right behind them.
        const isApart = across > (along < 0.1 ? 0.75 : 0.35) * boardScale;
        expect(isApart, `${one} and ${other}`).toBe(true);
      }
    }
    // The next pad is 1.65 meters away. Only all six together need more room.
    const farthest = group.length < 6 ? 1.65 : 2.3;
    for (const { x } of places) expect(Math.abs(x)).toBeLessThan(farthest);
  },
);

/** Both feet of everybody are on a plate or next to it, and never on its edge. */
test("nobody floats, whatever pad they share", () => {
  const wrong: string[] = [];
  for (const [number, pad] of district.entries()) {
    // There, everybody stands closer together, see below.
    if (pad.area === "CANAL" || pad.kind === "START") continue;
    for (const group of groups) {
      const pads = numbers.map((figure) =>
        group.includes(figure) ? number : district.length + figure,
      );
      const offsets = arrangeFigures(pads, looks);
      for (const figure of group) {
        const { x, y, z } = at(offsets, figure);
        const distances = district
          .filter((other) => Math.abs(other.y - pad.y) < 0.05)
          .map((other) => Math.hypot(other.x - pad.x - x, other.z - pad.z - z));
        const nearest = Math.min(...distances);
        const isOnPlate = nearest < padRadius - 0.13;
        const isBeside = nearest > padRadius + 0.21;
        const height = isOnPlate ? padHeight : groundHeight;
        const isRight = Math.abs(padHeight + y - height) < 0.001;
        if (!isRight || (!isOnPlate && !isBeside)) {
          wrong.push(`${group} on pad ${number}`);
        }
      }
    }
  }
  expect(wrong).toEqual([]);
});

test("the small ones stand in front of the tall ones", () => {
  const { offsets } = arrange(numbers);
  const front = Math.max(...offsets.map(({ z }) => z));
  const smallest = Math.min(...looks.map(({ height }) => height));
  const inFront = numbers.filter((figure) => at(offsets, figure).z === front);
  expect(inFront.map((figure) => looks[figure]?.height)).toContain(smallest);
});

test.each(numbers)("figure %i stands in front when it has the turn", (turn) => {
  for (const group of groups.filter((others) => others.includes(turn))) {
    const pads = numbers.map((figure) =>
      group.includes(figure) ? street : elsewhere + figure,
    );
    const offsets = arrangeFigures(pads, looks, { turn });
    const front = Math.max(...group.map((figure) => at(offsets, figure).z));
    expect(at(offsets, turn).z).toBe(front);
  }
});

test("the own figure stands in front, too, whoever has the turn", () => {
  for (const own of numbers) {
    for (const turn of [undefined, ...numbers]) {
      const pads = numbers.map(() => street);
      const offsets = arrangeFigures(pads, looks, { turn, own });
      const front = Math.max(...numbers.map((one) => at(offsets, one).z));
      expect(at(offsets, own).z).toBe(front);
    }
  }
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
  "the dice of everybody in the group %j lie where they can be seen",
  (group) => {
    const { offsets } = arrange(group);
    // In front of the feet of everybody
    const front = Math.max(...group.map((figure) => at(offsets, figure).z));
    for (const figure of group) {
      const own = at(offsets, figure);
      const [one = alone, other = alone] = arrangeDice(street, own, false);
      expect(other.x - one.x).toBeGreaterThan(0.72);
      // It is clear whose dice they are.
      expect((one.x + other.x) / 2).toBeCloseTo(own.x);
      expect(Math.min(one.z, other.z)).toBeGreaterThan(front + 0.36);
    }
  },
);

test("no die falls off a container, a ramp or a bridge", () => {
  for (const [pad, { y, area }] of district.entries()) {
    if (y < 0.5 && area !== "CANAL") continue;
    for (const x of [-1, 0, 1]) {
      const offset = { x, y: 0, z: 0 };
      const [one = alone, other = alone] = arrangeDice(pad, offset, true);
      expect(other.x - one.x).toBeGreaterThan(0.72);
      for (const die of [one, other]) {
        expect(Math.hypot(die.x, die.z)).toBeLessThan(0.78);
      }
    }
  }
});

describe("at the start", () => {
  const place = (starting: readonly number[]) =>
    arrangeFigures(
      numbers.map((figure) => (starting.includes(figure) ? startPad : street)),
      looks,
    );

  test("everybody has a place of their own on the planks", () => {
    const offsets = place(numbers);
    for (const [index, one] of offsets.entries()) {
      const reach = looks[index]?.halfWidth ?? 0;
      expect(Math.abs(one.x) + reach).toBeLessThan(startReach.x + 0.1);
      expect(one.z).toBeGreaterThan(-startReach.back);
      expect(one.z).toBeLessThan(startReach.front - 0.75);
      for (const other of offsets.slice(index + 1)) {
        const isSameRow = one.z === other.z;
        expect(Math.abs(one.x - other.x)).toBeGreaterThan(
          isSameRow ? 1.8 : 0.9,
        );
      }
    }
  });

  test("nobody moves because somebody else has left", () => {
    const before = place(numbers);
    const after = place([1, 4]);
    for (const figure of [1, 4]) {
      expect(at(after, figure)).toEqual(at(before, figure));
    }
  });
});
