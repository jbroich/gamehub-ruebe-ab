import { expect, test } from "vitest";
import { district, startPad } from "../src/shared/map.ts";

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
      expect(distance).toBeLessThan(5);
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

test("there are enough turfs, spread over all areas", () => {
  const turfs = district.filter(({ kind }) => kind === "TURF");
  // With eight of them, a third of the games for two ended without any owner.
  expect(turfs).toHaveLength(18);
  const areas = new Set(district.map(({ area }) => area));
  expect(new Set(turfs.map(({ area }) => area))).toEqual(areas);
});

test("every area has a stew, and duels remain", () => {
  const pads = [...district.entries()];
  const stews = pads.filter(([, { kind }]) => kind === "STEW");
  expect(stews).toHaveLength(9);
  const areas = new Set(district.map(({ area }) => area));
  expect(new Set(stews.map(([, { area }]) => area))).toEqual(areas);
  expect(district.filter(({ kind }) => kind === "DUEL")).toHaveLength(8);
});
