import { describe, expect, test } from "vitest";
import { lastOrder } from "../src/client/minigames/last-order/last-order.ts";
import type { Moment } from "../src/client/minigames/moment.ts";
import {
  bellStep,
  createLastOrderRules,
  type Deed,
  type LastOrderDetails,
  lastStep,
  planKitchen,
} from "../src/shared/minigames/last-order.ts";
import { createRandom } from "../src/shared/random.ts";

function startRound(changes: Partial<LastOrderDetails> = {}) {
  const rules = createLastOrderRules({
    figureCount: 4,
    random: createRandom(1),
  });
  const details = { ...rules.details, ...changes };
  const round = lastOrder.start(details, 4);
  const createMoment = (moment: Partial<Moment> = {}): Moment => ({
    phase: "PLAYING",
    startsIn: 0,
    step: 100,
    seenStep: 100,
    pawns: rules.pawns,
    winners: [],
    ...moment,
  });
  const learn = (news: Partial<LastOrderDetails>) =>
    round.update({ ...details, ...news });
  return { round, createMoment, learn };
}

const orders = [
  [0, 1, 4],
  [1, 2, 3],
  [2, 3, 5],
  [0, 4, 5],
];

describe("the cards", () => {
  test("say what is missing, and count orders", () => {
    const { round, createMoment } = startRound({
      orders,
      served: [[1], [], [2, 3], []],
      points: [0, 1, 4, 2],
    });
    const cards = [0, 1, 2].map((position) =>
      round.describePawn(position, createMoment()),
    );
    expect(cards).toEqual(["Fisch, Wurst", "Käse, Ei, Brot", "Bier"]);
    expect(round.readScore?.(2, createMoment())).toEqual({ value: 4 });
  });
});

describe("the arrow", () => {
  test("shows the closest crate first, and then the own counter", () => {
    const { round, createMoment, learn } = startRound({ orders });
    const { crates, counters } = planKitchen(4);
    const moment = createMoment();
    const [fish, counter] = [crates[0], counters[0]];
    expect(round.findTarget?.(0, moment)).toEqual([fish?.x, 0, fish?.z]);
    learn({ orders, carried: [1, null, null, null] });
    expect(round.findTarget?.(0, moment)).toEqual([counter?.x, 0, counter?.z]);
    expect(round.findTarget?.(-1, moment)).toBeUndefined();
  });
});

describe("what happens", () => {
  const deed: Deed = { id: 0, step: 99, what: "TAKE", by: 0, kind: 1 };

  test("is told once, to both of them", () => {
    const { round, createMoment, learn } = startRound();
    const moment = createMoment();
    const tell = () => round.findHappenings?.(moment, moment);
    expect(tell()).toEqual([]);
    learn({ deeds: [deed] });
    expect(tell()).toEqual([{ kind: "TAKE", position: 0, text: "Käse" }]);
    expect(tell()).toEqual([]);
    const theft: Deed = { ...deed, id: 1, what: "STEAL", victim: 2 };
    learn({ deeds: [deed, theft] });
    expect(tell()).toEqual([
      { kind: "TAKE", position: 0, text: "Käse!" },
      { kind: "LOSE", position: 2, text: "Geklaut!" },
    ]);
  });

  test("warns whoever is about to be robbed, once", () => {
    const { round, createMoment, learn } = startRound();
    const moment = createMoment();
    const tell = () => round.findHappenings?.(moment, moment);
    const theft = { victim: 2, kind: 1, step: 100 };
    learn({ thefts: [theft, null, null, null] });
    expect(tell()).toEqual([{ kind: "WARN", position: 2, text: "Diebe!" }]);
    expect(tell()).toEqual([]);
  });
});

test("the clock runs until the kitchen closes", () => {
  const { round, createMoment } = startRound();
  const readAt = (step: number) => round.readMeter(createMoment({ step }));
  expect(readAt(0)).toEqual({ value: "0:40", caption: "Küche schließt" });
  expect(readAt(bellStep)).toEqual({ value: "0:10", caption: "zählt doppelt" });
  expect(readAt(lastStep + 5).value).toBe("0:00");
});

test("everybody hears about the bell, for a while", () => {
  const { round, createMoment } = startRound();
  const tellAt = (step: number) => round.tellNews?.(createMoment({ step }), []);
  expect(tellAt(bellStep - 1)).toBe("");
  expect(tellAt(bellStep + 10)).toMatch(/Letzte Bestellung/);
  expect(tellAt(bellStep + 200)).toBe("");
});

describe("the example", () => {
  test.each([2, 3, 4, 5, 6])("tells the whole story to all of %i", (count) => {
    for (let own = -1; own < count; own++) {
      const demo = lastOrder.demo?.start(count, own);
      if (!demo) throw new Error("There is no example");
      expect(demo.star).toBe(Math.max(0, own));
      // Nothing is missing: taking, stealing, being shoved, being done.
      expect(demo.captions).toHaveLength(5);
      demo.captions.slice(1).forEach(({ from, text }, before) => {
        expect(from - (demo.captions[before]?.from ?? 0)).toBeGreaterThan(42);
        expect(text.length).toBeLessThanOrEqual(45);
      });
      expect(demo.length).toBeLessThanOrEqual(15 * 30);
      let { pawns } = demo.rules;
      for (let step = 1; step <= demo.length; step++) {
        pawns = demo.rules.step(pawns, demo.steer(pawns, step), step);
      }
      const { points } = demo.rules.details as LastOrderDetails;
      expect(points[demo.star]).toBe(1);
    }
  });
});
