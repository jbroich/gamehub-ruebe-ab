import { describe, expect, test } from "vitest";
import { rules } from "../src/shared/board.ts";
import { district, homes, startPad, type PadKind } from "../src/shared/map.ts";
import { createRandom, drawFrom } from "../src/shared/random.ts";

test("every pad can be reached, and no way ends", () => {
  const reached = new Set([startPad]);
  // A set also visits what is added while it is being visited.
  for (const pad of reached) {
    const ways = district[pad]?.next ?? [];
    expect(ways, `Pad ${pad} is a dead end`).not.toHaveLength(0);
    for (const { to } of ways) reached.add(to);
  }
  expect(reached.size).toBe(district.length);
});

test("every way at a fork has a label, and only there", () => {
  for (const { next } of district) {
    const labels = new Set(next.map(({ label }) => label));
    if (next.length === 1) expect(labels).toEqual(new Set([undefined]));
    else {
      expect(labels).not.toContain(undefined);
      expect(labels.size).toBe(next.length);
    }
  }
});

test("neighbors are close enough for a jump", () => {
  for (const pad of district) {
    for (const { to } of pad.next) {
      const next = district[to];
      if (!next) throw new Error(`There is no pad ${to}`);
      const distance = Math.hypot(next.x - pad.x, next.z - pad.z);
      expect(distance).toBeGreaterThan(1.3);
      // From the ship, it is a leap ashore.
      expect(distance).toBeLessThan(pad.kind === "START" ? 6.5 : 5);
    }
  }
});

test("no two pads touch each other", () => {
  for (const [index, pad] of district.entries()) {
    for (const other of district.slice(index + 1)) {
      const distance = Math.hypot(other.x - pad.x, other.z - pad.z);
      // The plates are 1.8 meters wide from corner to corner.
      expect(distance).toBeGreaterThan(1.88);
    }
  }
});

/** How many steps it is from one turf to the next, for every way there is. */
function measureGaps(): number[] {
  const gaps: number[] = [];
  const follow = (pad: number, steps: number) => {
    for (const { to } of district[pad]?.next ?? []) {
      if (district[to]?.kind === "TURF") gaps.push(steps + 1);
      else follow(to, steps + 1);
    }
  };
  for (const [pad, { kind }] of district.entries()) {
    if (kind === "TURF") follow(pad, 0);
  }
  return gaps;
}

/** All pads of a kind by their numbers. */
const listPads = (kind: PadKind) =>
  [...district.keys()].filter((pad) => district[pad]?.kind === kind);
const areaCount = new Set(district.map(({ area }) => area)).size;
const countAreas = (pads: readonly number[]) =>
  new Set(pads.map((pad) => district[pad]?.area)).size;

describe("the turfs", () => {
  test("are few, but in every area", () => {
    const turfs = listPads("TURF");
    expect(turfs).toHaveLength(14);
    expect(countAreas(turfs)).toBe(areaCount);
  });

  test("lie so far apart that no walk passes two of them", () => {
    expect(Math.min(...measureGaps())).toBeGreaterThanOrEqual(rules.dieFaces);
  });

  test("lie so close that nobody walks for long without passing one", () => {
    expect(Math.max(...measureGaps())).toBeLessThanOrEqual(9);
  });

  test("do not even look close to each other across the lanes", () => {
    const turfs = listPads("TURF").flatMap((pad) => district[pad] ?? []);
    for (const [index, turf] of turfs.entries()) {
      for (const other of turfs.slice(index + 1)) {
        const distance = Math.hypot(other.x - turf.x, other.z - turf.z);
        expect(distance).toBeGreaterThan(7);
      }
    }
  });

  test("are equally many for everybody, whatever way they take", () => {
    const random = createRandom(1);
    const steps = 32;
    const counts = Array.from({ length: 2000 }, () => {
      let pad = startPad;
      let count = 0;
      for (let step = 0; step < steps; step++) {
        pad = drawFrom(random, district[pad]?.next ?? []).to;
        if (district[pad]?.kind === "TURF") count++;
      }
      return count;
    });
    // With the 18 turfs of before, it was anything from two to eight.
    expect(Math.min(...counts)).toBe(4);
    expect(Math.max(...counts)).toBe(5);
  });

  test("one in every area is the first one of somebody", () => {
    expect(homes).toHaveLength(rules.mostFigures);
    expect(homes.every((pad) => district[pad]?.kind === "TURF")).toBe(true);
    expect(countAreas(homes)).toBe(rules.mostFigures);
  });
});

test("whatever interrupts a walk is spread over the whole district", () => {
  expect(listPads("STEW")).toHaveLength(14);
  expect(listPads("DUEL")).toHaveLength(10);
  for (const kind of ["STEW", "DUEL", "SWAP", "TRAP"] as const) {
    expect(countAreas(listPads(kind)), kind).toBe(areaCount);
  }
});

test("only cash may lie on two pads in a row", () => {
  for (const { kind, next } of district) {
    if (kind === "CASH") continue;
    expect(next.map(({ to }) => district[to]?.kind)).not.toContain(kind);
  }
});
