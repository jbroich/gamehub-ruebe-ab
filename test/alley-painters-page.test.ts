import { Vector3 } from "three";
import { describe, expect, test } from "vitest";
import { alleyPainters } from "../src/client/minigames/alley-painters/alley-painters.ts";
import { PaintWatch } from "../src/client/minigames/alley-painters/paint-watch.ts";
import type { Moment } from "../src/client/minigames/moment.ts";
import {
  createGameShot,
  fieldOfView,
} from "../src/client/scene/alley-painters/alley-painters-scenery.ts";
import { MinigameCamera } from "../src/client/scene/minigame/minigame-camera.ts";
import { alleyPainters as server } from "../src/server/minigames/alley-painters.ts";
import {
  type AlleyPaintersDetails,
  createAlleyMove,
  createAlleyPaintersRules,
  findAlley,
  Floor,
} from "../src/shared/minigames/alley-painters.ts";
import { packPawn } from "../src/shared/messages.ts";
import { bodyRadius, createPawn, type Pawn } from "../src/shared/movement.ts";
import { badConnection, createWanderers, World } from "./network.ts";
import { watchGame } from "./watch-game.ts";

/** How many squares differ, as a share of all of them. */
function compare(one: ArrayLike<number>, other: ArrayLike<number>): number {
  const all = Array.from(one);
  return all.filter((color, at) => color !== other[at]).length / all.length;
}

test("all pages have the same alley, although hardly anything is sent", () => {
  const count = 4;
  const rules = createAlleyPaintersRules({ figureCount: count });
  const watches = rules.pawns.map((_, own) => {
    const watch = new PaintWatch(rules.details);
    watch.own = own;
    return watch;
  });
  const reports = new Map<number, AlleyPaintersDetails["report"]>();
  /** In how many squares pages were wrong before a report, and after it. */
  const mistakes: { before: number; after: number }[] = [];
  const [asked, sent] = [{ bytes: 0 }, { bytes: 0 }];
  const world: World = new World({
    starts: rules.pawns,
    conditions: badConnection,
    readInput: createWanderers(5, { shoveShare: 0.1 }),
    arena: {
      server(pawns, inputs, step) {
        const { report } = rules.details;
        const moved = rules.step(pawns, inputs, step);
        asked.bytes += JSON.stringify(moved.map(packPawn)).length;
        if (rules.details.report !== report) {
          reports.set(step, rules.details.report);
          sent.bytes += JSON.stringify(rules.details).length;
          for (const watch of watches) watch.update(rules.details);
        }
        return moved;
      },
      page: () => createAlleyMove(count),
    },
  });
  const lastSeen = watches.map(() => 0);
  world.onFrame = (player) => {
    const [watch, page] = [watches[player], world.pages[player]];
    const pawns = world.shownBy(player);
    if (!watch || !page || pawns.length === 0) return;
    const { own, others } = page.mirror.visibleSteps;
    const step = Math.floor(others / 30) * 30;
    const report = reports.get(step);
    const isDue = report && step > (lastSeen[player] ?? 0) && step > 60;
    const before = Uint8Array.from(watch.floor.colors);
    watch.follow({
      phase: "PLAYING",
      startsIn: 0,
      step: own,
      seenStep: others,
      pawns,
      winners: [],
    });
    if (!isDue) return;
    lastSeen[player] = step;
    const truth = new Floor(count);
    truth.learn(report);
    mistakes.push({
      before: compare(before, truth.colors),
      after: compare(watch.floor.colors, truth.colors),
    });
  };
  world.run(20_000);
  expect(mistakes.length).toBeGreaterThan(50);
  const average = (values: readonly number[]) =>
    values.reduce((sum, value) => sum + value, 0) / values.length;
  // What is left is the trail of the own figure, which is a moment ahead.
  expect(average(mistakes.map(({ before }) => before))).toBeLessThan(0.02);
  expect(average(mistakes.map(({ after }) => after))).toBeLessThan(0.015);
  // Everything about the paint is a small part of what the pawns need anyway.
  expect(sent.bytes).toBeLessThan(asked.bytes * 0.25);
});

test("whoever comes late sees all of the paint at once", () => {
  const rules = createAlleyPaintersRules({ figureCount: 3 });
  let { pawns } = rules;
  for (let step = 1; step <= 90; step++) {
    const input = { x: 1, z: 1, jump: false, shove: false };
    pawns = rules.step(
      pawns,
      pawns.map(() => input),
      step,
    );
  }
  const watch = new PaintWatch(rules.details);
  expect([...watch.floor.colors]).toEqual([...rules.floor.colors]);
  expect(watch.percentOf(0)).toBeGreaterThan(2);
});

describe("the numbers on the cards", () => {
  const figureCount = 3;
  /** As if everybody had so many rows of squares. */
  function paintRows(rows: readonly number[], step: number) {
    const floor = new Floor(figureCount);
    let row = 0;
    rows.forEach((count, by) => {
      floor.colors.fill(
        by + 1,
        row * floor.columns,
        (row + count) * floor.columns,
      );
      row += count;
    });
    return { figureCount, report: { step, cells: floor.pack() } };
  }
  const momentAt = (step: number): Moment => ({
    phase: "PLAYING",
    startsIn: 0,
    step: step + 4,
    seenStep: step,
    pawns: [],
    winners: [],
  });

  test("only change when it is worth it, or when somebody else leads", () => {
    // One of 34 rows is 3 percent.
    const watch = new PaintWatch(paintRows([10, 8, 5], 0));
    const read = () => [0, 1, 2].map((at) => watch.toldPercentOf(at));
    expect(read()).toEqual([29, 24, 15]);
    watch.update(paintRows([10, 9, 5], 30));
    // Nobody hears of it before they can see it.
    watch.follow(momentAt(29));
    expect(watch.percentOf(1)).toBe(24);
    watch.follow(momentAt(30));
    expect(watch.percentOf(1)).toBe(26);
    expect(read()).toEqual([29, 24, 15]);
    watch.update(paintRows([10, 11, 6], 60));
    watch.follow(momentAt(60));
    expect(read()).toEqual([29, 32, 15]);
  });

  test("are more exact in the end", () => {
    const watch = new PaintWatch(paintRows([10, 8, 5], 0));
    watch.update({ ...paintRows([10, 9, 5], 30), isOver: true });
    watch.follow(momentAt(30));
    expect(watch.toldPercentOf(1)).toBe(26.5);
  });
});

test.each([2, 4, 6])("cards and ranking tell the same (%i)", (figureCount) => {
  let splashCount = 0;
  for (const seed of [1, 2, 3]) {
    const watched = watchGame(server, alleyPainters, { figureCount, seed });
    const values = watched.scores.map((score) => score?.value ?? 0);
    const [winners = []] = watched.ranking;
    for (const winner of winners) {
      expect(values[winner]).toBe(Math.max(...values));
    }
    const { happenings, changes } = watched;
    splashCount += happenings.filter(({ text }) => text === "Platsch!").length;
    // Nobody could read more numbers than that.
    expect(changes.length / figureCount).toBeLessThan(20);
  }
  expect(splashCount).toBeGreaterThan(0);
});

test("tells who paints for whom, and only for a moment", () => {
  const details = createAlleyPaintersRules({ figureCount: 3 }).details;
  const game = alleyPainters.start(details, 3);
  const smeared = (steps: number): Pawn[] => [
    createPawn(0, 0),
    { ...createPawn(2, 0), ...{ smear: { by: 0, steps } } },
    createPawn(4, 0),
  ];
  const at = (steps: number): Moment => ({
    phase: "PLAYING",
    startsIn: 0,
    step: 50,
    seenStep: 45,
    pawns: smeared(steps),
    winners: [],
  });
  const names = ["Mia", "Jonas", "Lena"];
  expect(game.tellNews?.(at(48), names)).toBe("Jonas malt für Mia");
  expect(game.tellNews?.(at(5), names)).toBe("");
  expect(game.describePawn(1, at(48))).toBe("malt für andere");
  expect(game.describePawn(0, at(48))).toBe("malt");
});

test.each([2, 4, 5, 6])("the whole alley is in the picture (%i)", (count) => {
  const { halfWidth, halfDepth } = findAlley(count);
  const camera = new MinigameCamera(fieldOfView);
  camera.show(createGameShot(count));
  camera.advance(0, Infinity);
  const placeOf = (x: number, y: number, z: number) => {
    const place = { x: 0, y: 0 };
    expect(camera.project(new Vector3(x, y, z), place)).toBe(true);
    return place;
  };
  for (const side of [-1, 1]) {
    const corner = placeOf(side * halfWidth, 0, halfDepth);
    expect(corner.x).toBeGreaterThan(0.01);
    expect(corner.x).toBeLessThan(0.99);
    // The cards of the players begin there.
    expect(corner.y).toBeLessThan(0.86);
  }
  // Below the title and the news, there is room for every head.
  const head = placeOf(0, 1.9, bodyRadius - halfDepth);
  expect(head.y).toBeGreaterThan(count > 4 ? 0.165 : 0.145);
  const size = placeOf(0, 0, 0).y - placeOf(0, 1.8, 0).y;
  expect(size).toBeGreaterThan(count > 4 ? 0.13 : 0.165);
});
