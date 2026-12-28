import { describe, expect, test } from "vitest";
import {
  addCrate,
  breakOff,
  crateSizes,
  emptyTower,
  findBreak,
  settle,
  shapeOf,
  sumHeights,
  type CrateKind,
  type Tower,
} from "../src/shared/minigames/crate-tower.ts";
import {
  cosineOf,
  sineOf,
  sineOfTurns,
} from "../src/shared/minigames/trigonometry.ts";
import { createRandom } from "../src/shared/random.ts";

const calm = 0;

/** The largest strain of all joints. */
function strainOf(tower: Tower): number {
  return Math.max(0, ...shapeOf(tower).strains.map(Math.abs));
}

function wait(tower: Tower, steps: number, wind = calm): Tower {
  let current = tower;
  for (let step = 0; step < steps; step++) {
    current = settle(current, wind);
  }
  return current;
}

function build(offsets: readonly number[], kind: CrateKind = "USUAL"): Tower {
  return offsets.reduce(
    (tower, offset) => wait(addCrate(tower, kind, offset), 40),
    emptyTower,
  );
}

test("sine and cosine are close enough to the real ones", () => {
  for (let turns = -2; turns < 2; turns += 0.013) {
    const real = Math.sin(2 * Math.PI * turns);
    expect(Math.abs(sineOfTurns(turns) - real)).toBeLessThan(0.002);
  }
  for (let angle = -1; angle <= 1; angle += 0.05) {
    expect(sineOf(angle)).toBeCloseTo(Math.sin(angle), 3);
    expect(cosineOf(angle)).toBeCloseTo(Math.cos(angle), 3);
  }
});

describe("a tower", () => {
  test("stands straight if every crate is in the middle", () => {
    const tower = build([0, 0, 0, 0, 0, 0, 0, 0]);
    const { top, strains } = shapeOf(tower);
    expect(top).toEqual({
      x: 0,
      y: expect.closeTo(8 * crateSizes.USUAL.height, 6) as number,
      angle: 0,
    });
    expect(strains).toEqual(strains.map(() => 0));
  });

  test("leans to where its weight is, and more so the higher it gets", () => {
    const leanOf = (offsets: number[]) => shapeOf(build(offsets)).top.angle;
    expect(leanOf([0, 0.2, 0, 0])).toBeGreaterThan(0.002);
    expect(leanOf([0, -0.2, 0, 0])).toBeCloseTo(-leanOf([0, 0.2, 0, 0]), 9);
    expect(leanOf([0, 0.2, 0, 0, 0, 0, 0])).toBeGreaterThan(
      1.2 * leanOf([0, 0.2, 0, 0]),
    );
  });

  test("gets better if the next crate is put on the other side", () => {
    const crooked = build([0, 0.25, 0.1, 0]);
    const worse = wait(addCrate(crooked, "USUAL", 0.2), 60);
    const better = wait(addCrate(crooked, "USUAL", -0.3), 60);
    expect(strainOf(better)).toBeLessThan(strainOf(crooked));
    expect(strainOf(worse)).toBeGreaterThan(strainOf(crooked));
  });

  test("sways after a crate that landed beside the middle, and calms down", () => {
    const tower = addCrate(build([0, 0, 0, 0]), "USUAL", 0.3);
    const angles = Array.from(
      { length: 200 },
      (_, step) => wait(tower, step).sway,
    );
    expect(Math.max(...angles.slice(0, 60))).toBeGreaterThan(0.01);
    expect(Math.min(...angles.slice(0, 100))).toBeLessThan(-0.002);
    expect(Math.max(...angles.slice(150).map(Math.abs))).toBeLessThan(0.002);
  });

  test("bends with the wind, and a high one bends further", () => {
    const [low, high] = [build([0, 0]), build(Array(9).fill(0) as number[])];
    expect(wait(low, 120, 0.5).sway).toBeGreaterThan(0.005);
    expect(wait(high, 120, 0.5).sway).toBeGreaterThan(
      1.5 * wait(low, 120, 0.5).sway,
    );
  });
});

describe("what falls", () => {
  test("has its weight beyond the edge it rests on, and nothing else does", () => {
    const { halfWidth } = crateSizes.USUAL;
    const [first] = build([0]).crates;
    if (!first) throw new Error("There is no crate");
    const put = (offset: number) =>
      findBreak(addCrate(build([0]), "USUAL", offset));
    expect(put(halfWidth - 0.02)).toBeUndefined();
    expect(put(halfWidth + 0.02)).toEqual({ joint: 1, side: 1 });
    expect(put(-halfWidth - 0.02)).toEqual({ joint: 1, side: -1 });
  });

  test("breaks where the strain is the largest", () => {
    // Each of them is only a bit off, but together they are too much.
    let tower = emptyTower;
    let broken;
    for (let count = 0; count < 20 && !broken; count++) {
      tower = wait(addCrate(tower, "USUAL", 0.24), 5);
      broken = findBreak(tower);
    }
    expect(broken?.side).toBe(1);
    expect(tower.crates.length).toBeGreaterThan(3);
    // The second crate still has most of the others above it.
    expect(broken?.joint).toBeLessThan(3);
    const rest = breakOff(tower, broken?.joint ?? 0, 1);
    expect(rest.crates).toHaveLength(broken?.joint ?? 0);
    expect(findBreak(rest)).toBeUndefined();
  });

  test("has leaned visibly for a while before", () => {
    const random = createRandom(5);
    let collapses = 0;
    for (let round = 0; round < 150; round++) {
      let tower = emptyTower;
      const strains: number[] = [];
      for (let count = 0; count < 16; count++) {
        tower = addCrate(tower, "USUAL", 0.5 * (random() + random() - 1));
        // Whatever slips off at once was put beside the tower, for all to see.
        if (findBreak(tower)) break;
        strains.length = 0;
        for (let step = 0; step < 60; step++) {
          tower = settle(tower, calm);
          strains.push(strainOf(tower));
          if (findBreak(tower)) break;
        }
        if (!findBreak(tower)) continue;
        collapses++;
        // A quarter of a second in which everybody sees what is coming.
        expect(strains.at(-8) ?? 1).toBeGreaterThan(0.75);
        break;
      }
    }
    expect(collapses).toBeGreaterThan(50);
  });
});

test("the height is the sum of all crates", () => {
  const tower = addCrate(addCrate(build([0]), "FLAT", 0), "TALL", 0.1);
  const { FLAT, USUAL, TALL } = crateSizes;
  expect(sumHeights(tower.crates)).toBeCloseTo(
    FLAT.height + USUAL.height + TALL.height,
  );
});
