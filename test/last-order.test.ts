import { describe, expect, test } from "vitest";
import {
  bellStep,
  counters,
  createLastOrderPawns,
  createLastOrderRules,
  distanceBetween,
  hatches,
  ingredients,
  isComplete,
  lastOrder,
  type LastOrderDetails,
  lastStep,
  listMissing,
  moveCooks,
  type Place,
} from "../src/shared/minigames/last-order.ts";
import { packPawn, unpackPawn } from "../src/shared/messages.ts";
import {
  bodyRadius,
  idle,
  type Input,
  type Pawn,
} from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { createWanderers } from "./network.ts";

const figureCounts = [2, 3, 4, 5, 6];

type Places = Readonly<Record<number, Partial<Pawn>>>;
type Inputs = Readonly<Record<number, Input>>;

function startRound(figureCount = 4, seed = 1) {
  const rules = createLastOrderRules({
    figureCount,
    random: createRandom(seed),
  });
  // The frame only knows the function, not the object it belongs to.
  const { step: play } = rules;
  let pawns = rules.pawns;
  let step = 0;
  return {
    rules,
    details: () => rules.details,
    pawns: () => pawns,
    pawn: (position: number) => pawns[position] as Pawn,
    place(places: Places) {
      pawns = pawns.map((pawn, position) => ({ ...pawn, ...places[position] }));
    },
    skipTo(next: number) {
      step = next;
    },
    pass(count: number, inputs: Inputs = {}) {
      for (; count > 0; count--) {
        step++;
        pawns = play(
          pawns,
          pawns.map((_, position) => inputs[position] ?? idle),
          step,
        );
      }
    },
  };
}

type Round = ReturnType<typeof startRound>;

const besideCounter = (kind: number): Place => {
  const { x, z } = counters[kind] as Place;
  return { x, z: z + (z > 0 ? -1 : 1) * 1.05 };
};

/** In the middle of the room, where nobody reaches anything. */
const middle = { x: 0, z: -0.6 };

/** Brings somebody everything that is on the slip. */
function fillPlate(round: Round, position: number, spare = 0): void {
  while (listMissing(round.details(), position).length > spare) {
    const [next = 0] = listMissing(round.details(), position);
    round.place({ [position]: besideCounter(next) });
    round.pass(1);
  }
}

describe("the kitchen", () => {
  test.each(figureCounts)("is ready for %i cooks", (figureCount) => {
    const { rules, details } = startRound(figureCount);
    const pawns = createLastOrderPawns(figureCount);
    expect(rules.pawns).toEqual(pawns);
    pawns.forEach((pawn, index) => {
      for (const other of pawns.slice(index + 1)) {
        expect(distanceBetween(pawn, other)).toBeGreaterThan(2 * bodyRadius);
      }
      expect(Math.abs(pawn.x)).toBeLessThan(lastOrder.halfWidth - bodyRadius);
    });
    expect(details().orders).toHaveLength(figureCount);
    for (const order of details().orders) {
      expect(new Set(order).size).toBe(lastOrder.orderSize);
      for (const kind of order) expect(ingredients[kind]).toBeDefined();
    }
  });

  test("has room between everything", () => {
    counters.forEach((counter, index) => {
      for (const other of counters.slice(index + 1)) {
        const { halfWidth, halfDepth } = lastOrder.counter;
        const besides = Math.abs(counter.x - other.x) - 2 * halfWidth;
        const before = Math.abs(counter.z - other.z) - 2 * halfDepth;
        expect(Math.max(besides, before)).toBeGreaterThan(0.95);
      }
      for (const hatch of hatches) {
        expect(distanceBetween(counter, hatch)).toBeGreaterThan(2);
      }
    });
    expect(counters).toHaveLength(ingredients.length);
  });
});

describe("a cook", () => {
  test("only takes what is on the slip, and only once", () => {
    const round = startRound();
    const [order = []] = round.details().orders;
    const [first = 0] = order;
    round.place({ 0: besideCounter(first) });
    round.pass(3);
    expect(round.details().plates[0]).toEqual([first]);
    expect(round.details().stock[first]).toBe(lastOrder.mostStock - 1);
    const useless = ingredients.findIndex((_, kind) => !order.includes(kind));
    round.place({ 0: besideCounter(useless) });
    round.pass(3);
    expect(round.details().plates[0]).toEqual([first]);
    expect(listMissing(round.details(), 0)).toHaveLength(2);
  });

  test("gets nothing from an empty counter until it is filled again", () => {
    const round = startRound(2);
    const [first = 0] = round.details().orders[0] ?? [];
    const all = round.details();
    // Only the counter that matters is empty.
    Object.assign(all, {
      stock: all.stock.map((count, kind) => (kind === first ? 0 : count)),
    });
    round.place({ 0: besideCounter(first), 1: middle });
    round.pass(5);
    expect(round.details().plates[0]).toEqual([]);
    round.pass(lastOrder.restockSteps / 2);
    expect(round.details().plates[0]).toEqual([first]);
  });

  test("serves a complete order and gets the next one", () => {
    const round = startRound();
    fillPlate(round, 0);
    expect(isComplete(round.details(), 0)).toBe(true);
    const before = round.details().orders[0];
    const { x, z } = hatches[1] as Place;
    round.place({ 0: { x: x - 0.6, z } });
    round.pass(1);
    expect(round.details().points).toEqual([1, 0, 0, 0]);
    expect(round.details().plates[0]).toEqual([]);
    expect(round.details().orders[0]).not.toBe(before);
    expect(round.details().services).toEqual([
      { step: expect.any(Number) as number, by: 0, hatch: 1, points: 1 },
    ]);
  });

  test("cannot serve half of it", () => {
    const round = startRound();
    fillPlate(round, 0, 1);
    const { x, z } = hatches[0] as Place;
    round.place({ 0: { x: x + 0.6, z } });
    round.pass(3);
    expect(round.details().points).toEqual([0, 0, 0, 0]);
    expect(round.details().plates[0]).toHaveLength(2);
  });
});

describe("a shove", () => {
  /** The second cook has everything, and the first one stands next to them. */
  function meet(seed: number) {
    const round = startRound(3, seed);
    fillPlate(round, 1);
    round.place({
      0: { ...middle, x: -0.6, facingX: 1, facingZ: 0 },
      1: { ...middle, x: 0.6 },
      2: { x: -5, z: 2.6 },
    });
    return round;
  }
  const shove: Input = { ...idle, x: 0.1, shove: true };
  const seeds = Array.from({ length: 30 }, (_, seed) => seed);
  const sharesSomething = (seed: number) => {
    const { orders } = startRound(3, seed).details();
    return orders[0]?.some((kind) => orders[1]?.includes(kind)) ?? false;
  };

  test("takes what is missing out of the hands of others", () => {
    const seed = seeds.find(sharesSomething) as number;
    const round = meet(seed);
    round.pass(1, { 0: shove });
    const { plates, orders, flights, loose } = round.details();
    expect(plates[0]).toHaveLength(1);
    expect(plates[1]).toHaveLength(2);
    expect(orders[0]).toContain(plates[0]?.[0]);
    expect(flights.at(-1)).toMatchObject({ from: { pawn: 1 }, to: 0 });
    expect(loose).toEqual([]);
    // Right after that, nobody can take the next one.
    round.pass(24);
    round.place({ 1: { ...round.pawn(0), x: round.pawn(0).x + 1.2 } });
    round.pass(1, { 0: shove });
    expect(round.details().plates[1]).toHaveLength(2);
  });

  test("without any use for it throws something on the floor", () => {
    const seed = seeds.find((one) => !sharesSomething(one)) as number;
    const round = meet(seed);
    round.pass(1, { 0: shove });
    const { plates, loose } = round.details();
    expect(plates[0]).toEqual([]);
    expect(plates[1]).toHaveLength(2);
    expect(loose).toHaveLength(1);
    const [lost] = loose;
    if (!lost) return;
    // Whoever needs it may have it, once it has landed.
    round.place({
      0: { x: -5, z: 1 },
      1: { x: lost.x, z: lost.z, velocityX: 0, staggerSteps: 0 },
    });
    round.pass(lastOrder.landingSteps + 5);
    expect(round.details().loose).toEqual([]);
    expect(round.details().plates[1]).toHaveLength(3);
  });

  test("into thin air costs something from the own plate", () => {
    const round = startRound(2);
    fillPlate(round, 0);
    round.place({ 0: middle, 1: { x: -5, z: 2.6 } });
    round.pass(1, { 0: shove });
    expect(round.details().plates[0]).toHaveLength(2);
    expect(round.details().loose).toHaveLength(1);
  });

  test("misses whoever jumps", () => {
    const round = meet(3);
    round.place({ 1: { y: 1.2, velocityY: 1 } });
    round.pass(1, { 0: shove });
    expect(round.details().plates[1]).toHaveLength(3);
  });
});

describe("the bell", () => {
  test("gives everybody the same slip", () => {
    const round = startRound(5);
    fillPlate(round, 0, 1);
    round.place({ 0: middle });
    round.skipTo(bellStep - 1);
    round.pass(1);
    const { isLast, orders, plates } = round.details();
    expect(isLast).toBe(true);
    expect(new Set(orders.map((order) => order.join())).size).toBe(1);
    // Whatever does not belong to it anymore is gone.
    for (const kind of plates[0] ?? []) expect(orders[0]).toContain(kind);
  });

  test("pays the first ones, and then the kitchen closes", () => {
    const round = startRound(4);
    round.skipTo(bellStep - 1);
    round.pass(1);
    const { x, z } = hatches[0] as Place;
    for (const position of [2, 0, 3]) {
      expect(round.rules.isOver).toBe(false);
      Object.assign(round.details(), {
        stock: ingredients.map(() => lastOrder.mostStock),
      });
      fillPlate(round, position);
      round.place({ [position]: { x: x + 0.6, z } });
      round.pass(1);
      expect(listMissing(round.details(), position)).toEqual([]);
      expect(isComplete(round.details(), position)).toBe(false);
      round.place({ [position]: { x: position, z: 2.7 } });
    }
    expect(round.details().points).toEqual([2, 0, 3, 1]);
    expect(round.rules.isOver).toBe(true);
    expect(round.rules.rank()).toEqual([[2], [0], [3], [1]]);
  });

  test("does not wait for anybody forever", () => {
    const round = startRound(3);
    round.skipTo(lastStep - 1);
    expect(round.rules.isOver).toBe(false);
    round.pass(1);
    expect(round.rules.isOver).toBe(true);
    expect(round.rules.rank()).toEqual([[0, 1, 2]]);
  });
});

test.each(figureCounts)("no plate ever holds a wrong thing (%i)", (count) => {
  const round = startRound(count, 7);
  const wander = createWanderers(2, { shoveShare: 0.5, jumpShare: 0.2 });
  for (let step = 1; step <= lastStep; step++) {
    const inputs = Object.fromEntries(
      Array.from({ length: count }, (_, player) => [
        player,
        wander(player, step * 33),
      ]),
    );
    round.pass(1, inputs);
    const { plates, orders, stock, loose, flights } = round.details();
    plates.forEach((plate, position) => {
      expect(new Set(plate).size).toBe(plate.length);
      for (const kind of plate) expect(orders[position]).toContain(kind);
    });
    for (const left of stock) {
      expect(left).toBeGreaterThanOrEqual(0);
      expect(left).toBeLessThanOrEqual(lastOrder.mostStock);
    }
    expect(loose.length).toBeLessThanOrEqual(lastOrder.mostLoose);
    expect(flights.length).toBeLessThanOrEqual(lastOrder.rememberedFlights);
  }
});

test("pages move everybody the same way as the server", () => {
  const rules = createLastOrderRules({
    figureCount: 6,
    random: createRandom(2),
  });
  const wander = createWanderers(5, { shoveShare: 0.3, jumpShare: 0.4 });
  let here: readonly Pawn[] = rules.pawns;
  let there: readonly Pawn[] = rules.pawns;
  for (let step = 1; step <= 600; step++) {
    const inputs = here.map((_, player) => wander(player, step * 33));
    here = rules.step(here, inputs, step);
    const packed = JSON.stringify(moveCooks(there, inputs, step).map(packPawn));
    there = (JSON.parse(packed) as ReturnType<typeof packPawn>[]).map(
      unpackPawn,
    );
    expect(there).toEqual(here);
  }
  const text = JSON.stringify(rules.details);
  expect(JSON.parse(text) as LastOrderDetails).toEqual(rules.details);
});
