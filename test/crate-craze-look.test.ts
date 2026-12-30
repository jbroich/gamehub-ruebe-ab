import { describe, expect, test } from "vitest";
import { crateCraze } from "../src/client/minigames/crate-craze/crate-craze.ts";
import { viewSite } from "../src/client/minigames/crate-craze/site-view.ts";
import { topple } from "../src/client/minigames/crate-craze/topple.ts";
import type { Moment } from "../src/client/minigames/moment.ts";
import {
  crateCraze as rules,
  Yard,
  type CrateCrazeDetails,
} from "../src/shared/minigames/crate-craze.ts";
import type { CrateKind } from "../src/shared/minigames/crate-tower.ts";
import { wantsToDrop } from "./careless-builder.ts";

/** The first one builds, the second one drops everything, the third one sleeps. */
const details: CrateCrazeDetails = {
  figureCount: 3,
  drops: [[38, 84], [25], []],
  kinds: ["USUAL", "USUAL", "FLAT", "TALL"],
  gusts: [{ startsAt: 300, steps: 60, strength: 0.7 }],
};
const names = ["Mia", "Jonas", "Lena"];

function at(step: number, changes: Partial<Moment> = {}): Moment {
  return {
    phase: "PLAYING",
    startsIn: 0,
    step,
    seenStep: step,
    pawns: [],
    winners: [],
    ...changes,
  };
}

const start = (news = details) => crateCraze.start(news, 3);

describe("what the cards say", () => {
  const describeAll = (moment: Moment) =>
    names.map((_, position) => start().describePawn(position, moment));

  test("the crates of every tower, and who leads", () => {
    expect(describeAll(at(160))).toEqual([
      "2 Kisten, vorn",
      "0 Kisten",
      "0 Kisten",
    ]);
  });

  test("nobody leads as long as all are equal", () => {
    expect(describeAll(at(10))).toEqual(["0 Kisten", "0 Kisten", "0 Kisten"]);
  });

  test("whoever has just lost something is told so", () => {
    expect(describeAll(at(45))[1]).toBe("Brennholz");
  });

  test("only the crates count in the end", () => {
    const moment = at(1000, { phase: "RANKING", winners: [0] });
    expect(describeAll(moment)).toEqual(["2 Kisten", "0 Kisten", "0 Kisten"]);
  });
});

test("the clock runs down to the storm, and then only the wind counts", () => {
  const round = start();
  expect(round.readMeter(at(0)).value).toBe("0:28");
  expect(round.readMeter(at(150))).toEqual({
    value: "0:23",
    caption: "bis zum Sturm",
  });
  // From the moment in which it is announced.
  expect(round.readMeter(at(280)).caption).toBe("Böe von links!");
  const surge = { startsAt: rules.buildSteps + 10, steps: 60, strength: 1.4 };
  round.update({ ...details, gusts: [surge] });
  expect(round.readMeter(at(rules.buildSteps + 40))).toEqual({
    value: "118",
    caption: "km/h Sturm",
  });
});

test("gusts and collapsed towers are news, single crates are not", () => {
  // Jonas is not as careful as he should be.
  const kinds = Array<CrateKind>(20).fill("USUAL");
  const yard = new Yard(3);
  yard.learn({ ...details, kinds, drops: [[], [], []], gusts: [] });
  let step = 0;
  const isStanding = () =>
    (yard.siteAt(1, step).collapse?.pieces.length ?? 0) < 2;
  while (isStanding() && step < rules.buildSteps) {
    const site = yard.siteAt(1, step++);
    if (wantsToDrop(site, step)) yard.drop(1, step);
  }
  const drops = [[25], yard.drops[1] ?? [], []];
  const round = start({ ...details, kinds, drops, gusts: [] });
  expect(round.tellNews?.(at(40), names)).toBe("");
  expect(round.tellNews?.(at(step + 5), names)).toBe(
    "Der Turm von Jonas ist jetzt Brennholz.",
  );
  expect(round.tellNews?.(at(step + 60), names)).toBe("");
  round.update({ ...details, kinds, drops });
  expect(round.tellNews?.(at(270), names)).toBe("Obacht, Böe von links!");
  expect(round.tellNews?.(at(rules.buildSteps + 5), names)).toContain("Sturm");
  expect(round.tellNews?.(at(5, { phase: "COUNTDOWN" }), names)).toBe("");
});

test("between two steps, towers and hooks are in between", () => {
  const yard = new Yard(3);
  yard.learn(details);
  const [before, between, after] = [110, 110.5, 111].map((step) =>
    viewSite(yard, 0, step),
  );
  const middle = ((before?.shape.top.x ?? 0) + (after?.shape.top.x ?? 0)) / 2;
  expect(between?.shape.top.x).toBeCloseTo(middle);
  // The second crate lands in one moment, and nothing is missing before it.
  for (let step = 95; step < 115; step += 0.25) {
    const { site, shape } = viewSite(yard, 0, step);
    expect(shape.seats).toHaveLength(site.tower.crates.length);
  }
});

test("what breaks off tips over to its side and comes down", () => {
  const pieces = [0, 0.5, 1].map((y) => ({
    kind: "USUAL" as const,
    seat: { x: 0.1, y: 2 + y, angle: 0.05 },
  }));
  for (const side of [-1, 1]) {
    const crates = topple({ step: 9, joint: 4, side, pieces });
    expect(crates).toHaveLength(3);
    for (const [index, { placeAt }] of crates.entries()) {
      const { seat } = pieces[index] ?? {};
      if (!seat) throw new Error("There is no such crate");
      const first = placeAt(0);
      // It starts where it was, so that nothing jumps.
      expect(first.x).toBeCloseTo(seat.x);
      expect(first.y).toBeCloseTo(seat.y);
      expect(side * (placeAt(0.5).x - seat.x)).toBeGreaterThan(-0.2);
      expect(side * placeAt(1).x).toBeGreaterThan(0.3);
      expect(placeAt(1.6).y).toBeLessThan(0);
      for (let time = 0; time < 1.5; time += 1 / 60) {
        const [from, to] = [placeAt(time), placeAt(time + 1 / 60)];
        expect(Math.hypot(to.x - from.x, to.y - from.y)).toBeLessThan(0.55);
      }
    }
  }
});
