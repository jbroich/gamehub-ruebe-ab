import { describe, expect, test } from "vitest";
import { lastOrder } from "../src/client/minigames/last-order/last-order.ts";
import type { Moment } from "../src/client/minigames/moment.ts";
import {
  bellStep,
  createLastOrderRules,
  type LastOrderDetails,
  lastStep,
} from "../src/shared/minigames/last-order.ts";
import { createRandom } from "../src/shared/random.ts";

function startRound(changes: Partial<LastOrderDetails> = {}) {
  const rules = createLastOrderRules({
    figureCount: 4,
    random: createRandom(1),
  });
  const details = {
    ...(rules.details as LastOrderDetails),
    ...changes,
  };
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
  return { round, createMoment };
}

describe("the cards", () => {
  test("count points, the slips say the rest", () => {
    const { round, createMoment } = startRound({ points: [0, 1, 4, 2] });
    const cards = [0, 1, 2, 3].map((position) =>
      round.describePawn(position, createMoment()),
    );
    expect(cards).toEqual(["0 Punkte", "1 Punkt", "4 Punkte", "2 Punkte"]);
  });

  test("say who does not have to do anything anymore", () => {
    const { round, createMoment } = startRound({
      isLast: true,
      points: [5, 0, 0, 0],
      services: [{ step: bellStep + 90, by: 0, hatch: 0, points: 3 }],
    });
    const moment = createMoment({ step: bellStep + 100 });
    expect(round.describePawn(0, moment)).toBe("5 Punkte, satt");
  });
});

test("the clock runs until the bell first, and then until the end", () => {
  const { round, createMoment } = startRound();
  const readAt = (step: number) => round.readMeter(createMoment({ step }));
  expect(readAt(0)).toEqual({ value: "0:27", caption: "bis es läutet" });
  expect(readAt(bellStep)).toEqual({
    value: "0:13",
    caption: "Küche schließt",
  });
  expect(readAt(lastStep + 5).value).toBe("0:00");
});

test("everybody hears the bell, for a while", () => {
  const { round, createMoment } = startRound({ isLast: true });
  const tellAt = (step: number) => round.tellNews?.(createMoment({ step }), []);
  expect(tellAt(bellStep + 10)).toMatch(/Letzte Bestellung/);
  expect(tellAt(bellStep + 200)).toBe("");
  const early = startRound();
  expect(early.round.tellNews?.(early.createMoment(), [])).toBe("");
});
