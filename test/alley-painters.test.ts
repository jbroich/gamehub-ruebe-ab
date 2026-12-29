import { describe, expect, test } from "vitest";
import {
  type AlleyPaintersDetails,
  alleyPainters,
  createAlleyMove,
  createAlleyPaintersRules,
  createAlleyPawns,
  findAlley,
  findEmptySteps,
  findPainter,
  findShares,
  findSmear,
  Floor,
} from "../src/shared/minigames/alley-painters.ts";
import {
  bodyRadius,
  createPawn,
  idle,
  type Input,
  type Pawn,
  shoveCoolDown,
} from "../src/shared/movement.ts";

const { smearSteps, refillSteps, lastStep, reportSteps } = alleyPainters;

/** Lets two stand next to each other, and the first one do something. */
function playTwo(steer: (step: number) => Input, steps: number) {
  const move = createAlleyMove(2);
  let pawns: Pawn[] = [createPawn(-0.6, 0), createPawn(0.6, 0)];
  const states: Pawn[][] = [];
  for (let step = 1; step <= steps; step++) {
    pawns = move(pawns, [steer(step), idle], step);
    states.push(pawns);
  }
  return states;
}

describe("the floor", () => {
  test("belongs to whoever ran there last", () => {
    const floor = new Floor(4);
    const paint = (by: number, step: number) =>
      floor.paint({ x: -2, z: 0 }, { x: 2, z: 0 }, { radius: 0.45, by, step });
    paint(0, 5);
    const colorAt = (x: number) => floor.colors[floor.findCell(x, 0)];
    expect(colorAt(0)).toBe(1);
    expect(colorAt(3)).toBe(0);
    paint(2, 9);
    expect(colorAt(0)).toBe(3);
    // Old news change nothing.
    paint(1, 7);
    expect(colorAt(0)).toBe(3);
  });

  test("does not care into how many pieces a way is cut", () => {
    const [once, often] = [new Floor(4), new Floor(4)];
    const [from, to] = [
      { x: -1.31, z: -0.7 },
      { x: 2.17, z: 1.44 },
    ];
    const brush = { radius: 0.45, by: 1, step: 3 };
    once.paint(from, to, brush);
    const pieces = 23;
    const placeAt = (share: number) => ({
      x: from.x + (to.x - from.x) * share,
      z: from.z + (to.z - from.z) * share,
    });
    for (let piece = 0; piece < pieces; piece++) {
      often.paint(
        placeAt(piece / pieces),
        placeAt((piece + 1) / pieces),
        brush,
      );
    }
    expect([...often.colors]).toEqual([...once.colors]);
  });

  test.each([2, 3, 4, 5, 6])("fits into a short report (%i)", (count) => {
    const floor = new Floor(count);
    const { halfWidth, halfDepth } = findAlley(count);
    for (let by = 0; by < count; by++) {
      const x = ((by + 0.5) / count - 0.5) * 2 * halfWidth;
      const [from, to] = [
        { x, z: -halfDepth },
        { x, z: halfDepth },
      ];
      floor.paint(from, to, { radius: 0.6, by, step: 4 });
    }
    const report = { step: 4, cells: floor.pack() };
    expect(report.cells.length).toBeLessThanOrEqual(1400);
    const other = new Floor(count);
    other.learn(report);
    expect([...other.colors]).toEqual([...floor.colors]);
    const shares = findShares(report, count);
    expect(shares).toHaveLength(count);
    expect(Math.min(...shares)).toBeGreaterThan(0.05);
  });

  test("keeps what is newer than a report", () => {
    const floor = new Floor(2);
    const report = { step: 10, cells: floor.pack() };
    const spot = { x: 1, z: 1 };
    floor.paint(spot, spot, { radius: 0.4, by: 0, step: 9 });
    floor.paint({ x: -1, z: 1 }, spot, { radius: 0.2, by: 1, step: 11 });
    floor.learn(report);
    expect(new Set(floor.colors)).toEqual(new Set([0, 2]));
  });
});

describe("a shove", () => {
  test("covers somebody in the paint of whoever shoved", () => {
    const states = playTwo((step) => ({ ...idle, shove: step === 1 }), 90);
    const smears = states.map(([, victim]) => findSmear(victim));
    const first = smears.findIndex(Boolean);
    expect(smears[first]).toEqual({ by: 0, steps: smearSteps });
    expect(smears.filter(Boolean)).toHaveLength(smearSteps);
    const [, victim] = states[first] as Pawn[];
    expect(findPainter(victim as Pawn, 1)).toBe(0);
    // Afterwards, everybody paints for themselves again.
    expect(findPainter(states.at(-1)?.[1] as Pawn, 1)).toBe(1);
  });

  test("empties the bucket, whether it hits or not", () => {
    const move = createAlleyMove(2);
    let pawns: Pawn[] = [createPawn(-4, 0), createPawn(4, 0)];
    const painters: (number | undefined)[] = [];
    for (let step = 1; step <= refillSteps + 3; step++) {
      pawns = move(pawns, [{ ...idle, shove: step === 1 }, idle], step);
      painters.push(findPainter(pawns[0] as Pawn, 0));
    }
    expect(painters[0]).toBeUndefined();
    expect(painters.at(-1)).toBe(0);
  });

  test("with an empty bucket is only a shove", () => {
    // The second one comes as soon as it can, and then again and again.
    const states = playTwo((step) => ({ ...idle, shove: step % 2 === 1 }), 200);
    const poured = states.filter(([, victim], index) => {
      const before = findSmear(states[index - 1]?.[1])?.steps ?? 0;
      return (findSmear(victim)?.steps ?? 0) > before;
    });
    expect(poured.length).toBeLessThanOrEqual(1);
    const empty = states.slice(5).map(([pawn]) => findEmptySteps(pawn));
    expect(Math.min(...empty)).toBeGreaterThan(0);
    expect(refillSteps).toBeGreaterThan(shoveCoolDown);
  });
});

test.each([2, 3, 4, 5, 6])("%i start apart from each other", (count) => {
  const pawns = createAlleyPawns(count);
  const { halfWidth, halfDepth } = findAlley(count);
  pawns.forEach((pawn, position) => {
    expect(Math.abs(pawn.x)).toBeLessThan(halfWidth - bodyRadius);
    expect(Math.abs(pawn.z)).toBeLessThan(halfDepth - bodyRadius);
    for (const other of pawns.slice(position + 1)) {
      const distance = Math.hypot(pawn.x - other.x, pawn.z - other.z);
      expect(distance).toBeGreaterThan(3);
    }
  });
});

test("a round tells little, ends in time and counts the stones", () => {
  const rules = createAlleyPaintersRules({ figureCount: 3 });
  let { pawns } = rules;
  const reports = new Set<string>();
  let step = 0;
  while (!rules.isOver) {
    step++;
    // Only the last one ever does anything.
    const runs = { ...idle, x: Math.floor(step / 60) % 2 ? -1 : 1, z: 0.2 };
    pawns = rules.step(pawns, [idle, idle, runs], step);
    reports.add(JSON.stringify(rules.details));
  }
  expect(step).toBe(lastStep);
  expect(reports.size).toBeLessThanOrEqual(lastStep / reportSteps + 2);
  expect(rules.rank()).toEqual([[2], [0, 1]]);
  const { report, isOver } = rules.details as AlleyPaintersDetails;
  expect(isOver).toBe(true);
  expect(report.step).toBe(lastStep);
  // Nobody paints anymore while the winner is celebrated.
  rules.step(pawns, [{ ...idle, x: 1 }, idle, idle], step + 1);
  expect(rules.rank()).toEqual([[2], [0, 1]]);
});
