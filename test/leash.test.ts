import { describe, expect, test } from "vitest";
import {
  hasCrossed,
  listCorners,
  measureFixedPart,
  moveLeash,
  type Spot,
  tangle,
} from "../src/shared/minigames/leash.ts";
import type { Bend } from "../src/shared/movement.ts";

const anchor: Spot = { x: 0, z: 0 };
const post: Spot = { x: 0, z: 2 };

/** Walks along these places in small steps. */
function walk(
  places: readonly Spot[],
  posts: readonly Spot[] = [post],
): readonly Bend[] {
  let bends: readonly Bend[] = [];
  let [from] = places as [Spot];
  for (const to of places.slice(1)) {
    const start = from;
    for (let step = 1; step <= 40; step++) {
      const next = {
        x: start.x + ((to.x - start.x) * step) / 40,
        z: start.z + ((to.z - start.z) * step) / 40,
      };
      bends = moveLeash(bends, anchor, posts, from, next);
      from = next;
    }
  }
  return bends;
}

const beside = (x: number, z: number): Spot => ({ x, z });

describe("a chain", () => {
  test("stays straight as long as nothing is in its way", () => {
    expect(walk([beside(-1, 3), beside(-1, 1), beside(1, 1)])).toEqual([]);
    // Closer to the anchor than the post
    expect(walk([beside(-1, 1), beside(1, 1), beside(1, 4)])).toEqual([]);
  });

  test("bends around a post, on either side", () => {
    const [bend, ...others] = walk([beside(-1, 3), beside(1, 3)]);
    expect(others).toEqual([]);
    expect(bend).toMatchObject({ ...post, halfTurns: 0 });
    const [mirrored] = walk([beside(1, 3), beside(-1, 3)]);
    expect(mirrored?.side).toBe(-(bend?.side ?? 0));
  });

  test("comes off again the way it got there, and only that way", () => {
    const there = [beside(-1, 3), beside(1, 3)];
    expect(walk([...there, beside(-1, 3)])).toEqual([]);
    const further = walk([...there, beside(1, 1), beside(1, 3)]);
    expect(further).toHaveLength(1);
    expect(walk([...there, beside(1, 1), beside(1, 3), beside(-1, 3)])).toEqual(
      [],
    );
  });

  test("winds up once more with every half turn", () => {
    const around = [
      beside(-1, 3),
      beside(1, 3),
      beside(1, 1),
      beside(-1, 1),
      beside(-1, 3),
      beside(1, 3),
      beside(1, 1),
      beside(-1, 1),
    ];
    const turnsAfter = (count: number) =>
      walk(around.slice(0, count)).map(({ halfTurns }) => halfTurns);
    expect(turnsAfter(3)).toEqual([0]);
    expect(turnsAfter(4)).toEqual([1]);
    expect(turnsAfter(6)).toEqual([2]);
    expect(turnsAfter(8)).toEqual([3]);
    const back = around.slice(0, 7).toReversed();
    expect(walk([...around, ...back])).toEqual([]);
  });

  test("gets shorter with everything it bends around", () => {
    const once = walk([beside(-1, 3), beside(1, 3)]);
    expect(measureFixedPart(once, anchor)).toBeCloseTo(2);
    const wound = walk([
      beside(-1, 3),
      beside(1, 3),
      beside(1, 1),
      beside(-1, 1),
    ]);
    expect(measureFixedPart(wound, anchor)).toBeGreaterThan(2.5);
  });

  test("catches on the next post behind the first one", () => {
    const second = { x: 2, z: 3 };
    const bends = walk(
      [beside(-1, 4), beside(1, 4), beside(3, 4), beside(3, 2.5)],
      [post, second],
    );
    expect(bends.map(({ x, z }) => ({ x, z }))).toEqual([post, second]);
  });

  test("follows a random walk back to the kennel", () => {
    const posts = [post, { x: 2, z: 1 }, { x: -2, z: 1.5 }];
    let seed = 7;
    const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    // Nobody gets closer to the middle of a trunk than their own body.
    const isFree = (from: Spot, to: Spot) =>
      Array.from({ length: 41 }, (_, step) => step / 40).every((share) =>
        posts.every(
          ({ x, z }) =>
            Math.hypot(
              from.x + (to.x - from.x) * share - x,
              from.z + (to.z - from.z) * share - z,
            ) > 0.7,
        ),
      );
    let caught = 0;
    for (let round = 0; round < 60; round++) {
      const path = [beside(0, 0.6)];
      while (path.length < 12) {
        const goal = beside(8 * next() - 4, 6 * next() - 1);
        if (isFree(path.at(-1) as Spot, goal)) path.push(goal);
      }
      if (walk(path, posts).length > 0) caught++;
      // Whoever goes back the same way has a free chain again.
      expect(walk([...path, ...path.toReversed().slice(1)], posts)).toEqual([]);
    }
    expect(caught).toBeGreaterThan(20);
  });
});

describe("two chains", () => {
  const other: Spot = { x: 4, z: 0 };
  const pull = (
    one: Spot,
    two: Spot,
    before: readonly [readonly Bend[], readonly Bend[]] = [[], []],
  ) =>
    tangle(
      { bends: before[0], anchor, end: one },
      { bends: before[1], anchor: other, end: two },
    );

  test("leave each other alone on their own sides", () => {
    expect(pull(beside(1, 3), beside(3, 3))).toEqual([[], []]);
  });

  test("are knotted where they cross, until both go back", () => {
    const knotted = pull(beside(3, 3), beside(1, 3));
    const [[knot], [same]] = knotted;
    expect(knot).toEqual(same);
    expect(knot).toMatchObject({ x: 2, z: 2, side: 0 });
    // A knot costs both of them more than the way to it.
    expect(measureFixedPart(knotted[0], anchor)).toBeGreaterThan(
      Math.hypot(2, 2) + 0.5,
    );
    expect(pull(beside(3, 4), beside(1, 4), knotted)).toEqual(knotted);
    expect(pull(beside(1, 3), beside(3, 3), knotted)).toEqual([[], []]);
  });

  test("stay knotted as long as one of them hangs somewhere else", () => {
    const [first, second] = pull(beside(3, 3), beside(1, 3));
    const caught: Bend = { x: 3, z: 4, side: 1, halfTurns: 0 };
    const stuck = [[...first, caught], second] as const;
    expect(pull(beside(1, 3), beside(3, 3), stuck)).toEqual(stuck);
  });
});

describe("whoever crosses a chain", () => {
  const end = beside(0, 4);
  const corners = listCorners([], anchor, end);
  const crosses = (from: Spot, to: Spot, before = corners) =>
    hasCrossed(before, corners, from, to, 1);

  test("is noticed on its whole length, except next to the dog", () => {
    expect(crosses(beside(-0.1, 2), beside(0.1, 2))).toBe(true);
    expect(crosses(beside(-0.3, 2), beside(-0.1, 2))).toBe(false);
    expect(crosses(beside(-0.1, 3.5), beside(0.1, 3.5))).toBe(false);
    expect(crosses(beside(-0.1, 5), beside(0.1, 5))).toBe(false);
  });

  test("may also stand still while the chain sweeps by", () => {
    const before = listCorners([], anchor, beside(-0.5, 4));
    expect(crosses(beside(-0.1, 2), beside(-0.1, 2), before)).toBe(true);
    expect(crosses(beside(0.1, 2), beside(0.1, 2), before)).toBe(false);
  });
});
