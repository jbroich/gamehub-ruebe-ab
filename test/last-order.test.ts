import { describe, expect, test } from "vitest";
import {
  bellStep,
  createCookMovement,
  createLastOrderPawns,
  createLastOrderRules,
  distanceBetween,
  findCrate,
  ingredients,
  lastOrder,
  type LastOrderDetails,
  lastStep,
  listMissing,
  type Place,
  planKitchen,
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
  const kitchen = planKitchen(figureCount);
  // The frame only knows the function, not the object it belongs to.
  const { step: play } = rules;
  let pawns = rules.pawns;
  let step = 0;
  return {
    rules,
    kitchen,
    details: () => rules.details,
    pawn: (position: number) => pawns[position] as Pawn,
    deeds: () => rules.details.deeds.map(({ what }) => what),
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

/** Where somebody bumps into a crate. */
function atCrate({ kitchen }: Round, kind: number): Place {
  const { x, z } = kitchen.crates[kind] as Place;
  const [farX, farZ] = [
    kitchen.halfWidth - bodyRadius,
    kitchen.halfDepth - bodyRadius,
  ];
  return {
    x: Math.max(-farX, Math.min(farX, x)),
    z: Math.max(-farZ, Math.min(farZ, z)),
  };
}

function atCounter({ kitchen }: Round, position: number): Place {
  const { x } = kitchen.counters[position] as Place;
  return { x, z: kitchen.halfDepth - bodyRadius };
}

/** In the middle of the room, where nobody reaches anything. */
const middle = { x: 0, z: -0.4 };

function take(round: Round, position: number, kind: number): void {
  round.place({ [position]: atCrate(round, kind) });
  round.pass(1);
}

function bring(round: Round, position: number): void {
  round.place({ [position]: atCounter(round, position) });
  round.pass(1);
}

/** Brings somebody whatever is missing, except for the last few. */
function fill(round: Round, position: number, spare = 0): void {
  const missing = listMissing(round.details(), position);
  for (const kind of missing.slice(0, missing.length - spare)) {
    take(round, position, kind);
    bring(round, position);
  }
}

/** A round in which two who stand next to each other need the same thing. */
function findSharedRound() {
  for (let seed = 1; ; seed++) {
    const round = startRound(4, seed);
    const [first = [], second = []] = round.details().orders;
    const shared = first.filter((kind) => second.includes(kind));
    const [kind] = shared;
    if (shared.length === 1 && kind !== undefined) return { round, kind };
  }
}

describe("the kitchen", () => {
  test.each(figureCounts)("is ready for %i cooks", (figureCount) => {
    const { rules, details, kitchen } = startRound(figureCount);
    const pawns = createLastOrderPawns(figureCount);
    expect(rules.pawns).toEqual(pawns);
    expect(kitchen.crates).toHaveLength(ingredients.length);
    expect(kitchen.counters).toHaveLength(figureCount);
    pawns.forEach((pawn, position) => {
      // Everybody starts right where their own counter is.
      expect(pawn.x).toBe(kitchen.counters[position]?.x);
      for (const other of pawns.slice(position + 1)) {
        expect(distanceBetween(pawn, other)).toBeGreaterThan(2);
      }
    });
    for (const order of details().orders) {
      expect(new Set(order).size).toBe(lastOrder.orderSize);
      for (const kind of order) expect(ingredients[kind]).toBeDefined();
    }
  });

  test("is larger for more cooks", () => {
    const measure = (count: number) => {
      const { halfWidth, halfDepth } = planKitchen(count);
      return halfWidth * halfDepth;
    };
    expect(measure(6) / measure(4)).toBeGreaterThan(1.4);
    expect(measure(5)).toBeGreaterThan(measure(4));
  });

  test.each(figureCounts)("nobody stands at two things at once (%i)", (n) => {
    const kitchen = planKitchen(n);
    const { crates, counters, halfWidth, halfDepth } = kitchen;
    const { counter, crate } = lastOrder;
    counters.slice(1).forEach(({ x }, position) => {
      const before = counters[position]?.x ?? 0;
      expect(x - before).toBeGreaterThan(2 * counter.halfWidth + 0.3);
    });
    const farX = halfWidth - bodyRadius;
    const farZ = halfDepth - bodyRadius;
    crates.forEach(({ x, z, wall }, kind) => {
      for (const along of [-crate.halfWidth, 0, crate.halfWidth]) {
        const place =
          wall === "BACK"
            ? { x: x + along, z: -farZ }
            : { x: Math.sign(x) * farX, z: z + along };
        expect(findCrate(kitchen, place)).toBe(kind);
      }
    });
    expect(findCrate(kitchen, middle)).toBeUndefined();
  });
});

describe("a cook", () => {
  test("only takes what is missing, and only one at a time", () => {
    const round = startRound();
    const order = round.details().orders[0] ?? [];
    const other = ingredients.findIndex((_, kind) => !order.includes(kind));
    take(round, 0, other);
    expect(round.details().carried[0]).toBeNull();
    const [first, second] = order as [number, number];
    take(round, 0, first);
    expect(round.details().carried[0]).toBe(first);
    take(round, 0, second);
    expect(round.details().carried[0]).toBe(first);
    expect(round.deeds()).toEqual(["TAKE"]);
  });

  test("puts it onto their own counter, and onto no other", () => {
    const round = startRound();
    const [first] = round.details().orders[0] as [number];
    take(round, 0, first);
    round.place({ 0: atCounter(round, 1), 1: middle });
    round.pass(3);
    expect(round.details().carried[0]).toBe(first);
    bring(round, 0);
    expect(round.details().carried[0]).toBeNull();
    expect(round.details().served[0]).toEqual([first]);
    expect(round.deeds()).toEqual(["TAKE", "BRING"]);
  });

  test("gets a point and another slip once everything is there", () => {
    const round = startRound();
    const before = round.details().orders[0];
    fill(round, 0, 1);
    expect(round.details().points[0]).toBe(0);
    fill(round, 0);
    expect(round.details().points).toEqual([1, 0, 0, 0]);
    expect(round.details().served[0]).toEqual([]);
    expect(round.details().orders[0]).not.toEqual(before);
    const finish = round.details().deeds.at(-1);
    expect(finish).toMatchObject({ what: "FINISH", by: 0, order: before });
  });

  test("gets twice as much in the last seconds", () => {
    const round = startRound();
    fill(round, 0, 1);
    round.skipTo(bellStep - 2);
    fill(round, 0);
    expect(round.details().points[0]).toBe(1);
    fill(round, 0);
    expect(round.details().points[0]).toBe(3);
  });

  test("reacts to nothing while they stagger", () => {
    const round = startRound();
    const [first] = round.details().orders[0] as [number];
    round.place({ 0: { ...atCrate(round, first), staggerSteps: 5 } });
    round.pass(3);
    expect(round.details().carried[0]).toBeNull();
    round.pass(3);
    expect(round.details().carried[0]).toBe(first);
  });
});

describe("somebody else's counter", () => {
  test("is good for whatever both need, but only once", () => {
    const { round, kind } = findSharedRound();
    take(round, 1, kind);
    bring(round, 1);
    round.place({ 0: atCounter(round, 1), 1: middle });
    round.pass(lastOrder.stealSteps);
    expect(round.details().carried[0]).toBeNull();
    expect(round.details().thefts[0]).toMatchObject({ victim: 1, kind });
    round.pass(1);
    expect(round.details().thefts[0]).toBeNull();
    expect(round.details().carried[0]).toBe(kind);
    expect(round.details().served[1]).toEqual([]);
    const theft = { what: "STEAL", by: 0, victim: 1 };
    expect(round.details().deeds.at(-1)).toMatchObject(theft);
    // From now on, there are bars around it for a while.
    round.place({ 0: middle });
    take(round, 1, kind);
    bring(round, 1);
    const stolenAt = 3 + lastOrder.stealSteps;
    expect(round.details().lidUntil[1]).toBe(stolenAt + lastOrder.lidSteps);
  });

  test("offers nothing that is not on the own slip", () => {
    const { round, kind } = findSharedRound();
    const other = round.details().orders[1]?.find((one) => one !== kind);
    take(round, 1, other as number);
    bring(round, 1);
    round.place({ 0: atCounter(round, 1), 1: middle });
    round.pass(5);
    expect(round.details().carried[0]).toBeNull();
    expect(round.details().served[1]).toEqual([other]);
  });

  test("is never robbed by somebody who just runs past it", () => {
    const { round, kind } = findSharedRound();
    take(round, 1, kind);
    bring(round, 1);
    const { x, z } = atCounter(round, 1);
    round.place({ 0: { x, z: z - 0.35 }, 1: middle });
    round.pass(1);
    expect(round.details().carried[0]).toBeNull();
  });

  test("is safe behind bars, and from whoever is shoved away in time", () => {
    const { round, kind } = findSharedRound();
    take(round, 1, kind);
    bring(round, 1);
    round.place({ 0: atCounter(round, 1), 1: middle });
    round.pass(lastOrder.stealSteps - 3);
    round.place({ 0: { staggerSteps: 6 } });
    round.pass(3);
    expect(round.details().thefts[0]).toBeNull();
    // Whoever was shoved has to begin again.
    round.pass(lastOrder.stealSteps);
    expect(round.details().carried[0]).toBeNull();
    round.pass(6);
    expect(round.details().carried[0]).toBe(kind);
    take(round, 1, kind);
    bring(round, 1);
    round.place({ 0: { ...atCounter(round, 0) }, 1: middle });
    round.pass(1);
    round.place({ 0: middle, 2: atCounter(round, 1) });
    round.pass(2 * lastOrder.stealSteps);
    expect(round.details().served[1]).toEqual([kind]);
  });
});

describe("a shove", () => {
  function shoveFirst(round: Round) {
    const [first] = round.details().orders[0] as [number];
    take(round, 0, first);
    round.place({
      0: middle,
      1: { x: middle.x + 1.3, z: middle.z, facingX: -1, facingZ: 0 },
      2: { x: -4, z: 1 },
      3: { x: 4, z: 1 },
    });
    round.pass(1, { 1: { ...idle, shove: true } });
    return first;
  }

  test("knocks out of the hands what somebody carries", () => {
    const round = startRound();
    const kind = shoveFirst(round);
    expect(round.details().carried[0]).toBeNull();
    const [lost] = round.details().loose;
    expect(lost).toMatchObject({ kind });
    const { halfWidth, halfDepth } = round.kitchen;
    expect(Math.abs(lost?.x ?? 99)).toBeLessThan(halfWidth - bodyRadius);
    expect(Math.abs(lost?.z ?? 99)).toBeLessThan(halfDepth - bodyRadius);
  });

  test("does not work twice in a row", () => {
    const round = startRound();
    const kind = shoveFirst(round);
    const [{ x = 0, z = 0 } = {}] = round.details().loose;
    round.place({ 1: { x: 4, z: -1 }, 3: { x: -4, z: -1 } });
    // Until a shove makes them stagger again, but not yet drop anything.
    round.pass(40);
    round.place({ 0: { x, z } });
    round.pass(1);
    expect(round.details().carried[0]).toBe(kind);
    expect(round.details().loose).toEqual([]);
    round.place({ 1: { x: x + 1.3, z, facingX: -1, facingZ: 0 } });
    round.pass(1, { 1: { ...idle, shove: true } });
    expect(round.pawn(0).staggerSteps).toBeGreaterThan(0);
    expect(round.details().carried[0]).toBe(kind);
  });

  test("leaves nothing on the floor forever", () => {
    const round = startRound();
    shoveFirst(round);
    const [{ x = 0 } = {}] = round.details().loose;
    const away = { x: x > 0 ? -5 : 5, z: 2 };
    round.place({ 0: away, 1: away, 2: away, 3: away });
    round.pass(lastOrder.looseSteps + 2);
    expect(round.details().loose).toEqual([]);
  });
});

describe("the end", () => {
  test("comes when the time is up", () => {
    const round = startRound();
    round.skipTo(lastStep - 2);
    round.pass(1);
    expect(round.rules.isOver).toBe(false);
    round.pass(1);
    expect(round.rules.isOver).toBe(true);
    const before = round.details();
    round.pass(5);
    expect(round.details()).toBe(before);
  });

  test("counts orders first, and then what is on the counter", () => {
    const round = startRound();
    // Nobody is in the way or gets anything on the side.
    round.place({ 0: { x: -2, z: 0.4 } });
    fill(round, 2);
    round.place({ 2: { x: 2, z: 0.4 } });
    fill(round, 1, 1);
    round.place({ 1: { x: 0.5, z: 0.4 } });
    fill(round, 3, 2);
    expect(round.rules.rank()).toEqual([[2], [1], [3], [0]]);
  });
});

test("a page predicts the same as the server", () => {
  const move = createCookMovement(4);
  const { halfWidth, halfDepth } = planKitchen(4);
  let pawns = createLastOrderPawns(4) as Pawn[];
  const wander = createWanderers(5, { shoveShare: 0.3, jumpShare: 0.4 });
  for (let step = 1; step < 400; step++) {
    const inputs = pawns.map((_, position) => wander(position, step * 33));
    const sent = pawns.map((pawn) => unpackPawn(packPawn(pawn)));
    pawns = move(pawns, inputs, step);
    expect(move(sent, inputs, step)).toEqual(pawns);
    for (const { x, z } of pawns) {
      expect(Math.abs(x)).toBeLessThanOrEqual(halfWidth - bodyRadius);
      expect(Math.abs(z)).toBeLessThanOrEqual(halfDepth - bodyRadius);
    }
  }
});

test("details are nothing but data", () => {
  const round = startRound();
  fill(round, 0);
  const details: LastOrderDetails = round.details();
  expect(JSON.parse(JSON.stringify(details))).toEqual(details);
});
