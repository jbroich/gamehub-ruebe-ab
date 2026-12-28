import { describe, expect, test } from "vitest";
import {
  createStocktakingRules,
  drawSecret,
  findBay,
  findBayCenter,
  findBayOf,
  findSchedule,
  placeCount,
  type Shelf,
  stocktaking,
  type StocktakingDetails,
} from "../src/shared/minigames/stocktaking.ts";
import {
  createPawn,
  type Input,
  idle,
  type Pawn,
  stepsPerSecond,
} from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

const { bayCount, rounds, points } = stocktaking;
const range = (count: number) => Array.from({ length: count }, (_, i) => i);
const placesPerBay = placeCount / bayCount;

/** A game in which somebody else decides where everybody stands. */
function start(figureCount = 3, seed = 1) {
  const rules = createStocktakingRules({
    figureCount,
    random: createRandom(seed),
  });
  let pawns: readonly Pawn[] = rules.pawns;
  let step = 0;
  let before: Shelf = [];
  return {
    rules,
    get step() {
      return step;
    },
    get schedule() {
      return findSchedule(rules.details.round);
    },
    /** Known once the shutter is up again. */
    get rightBay() {
      const { after = [] } = rules.details;
      return findBayOf(after.findIndex((good, i) => good !== before[i]));
    },
    place(position: number, bay: number) {
      const lane = (position % 3) - 1;
      pawns = pawns.map((pawn, index) =>
        index === position ? createPawn(findBayCenter(bay), lane) : pawn,
      );
    },
    passTo(last: number, inputs: readonly Input[] = []) {
      while (step < last && !rules.isOver) {
        pawns = rules.step(pawns, inputs, ++step);
        before = rules.details.before ?? before;
      }
    },
  };
}

const wrongBay = (right: number) => (right + 1) % bayCount;

describe("what is different", () => {
  test("is in a single bay, and it is really different", () => {
    for (const [number, { goodCount, changes }] of rounds.entries()) {
      const bays = new Set<number>();
      const kinds = new Set<string>();
      for (const seed of range(120)) {
        const secret = drawSecret(createRandom(seed), number);
        const { before, after, bay, change, changed } = secret;
        expect(before.filter(Boolean)).toHaveLength(goodCount);
        const different = range(placeCount).filter(
          (place) => before[place] !== after[place],
        );
        expect(different.toSorted()).toEqual(changed.toSorted());
        expect(different.map(findBayOf)).toEqual(different.map(() => bay));
        expect(different).toHaveLength(change === "SWAPPED" ? 2 : 1);
        const missing = different.filter((place) => !after[place]);
        expect(missing).toHaveLength(change === "MISSING" ? 1 : 0);
        expect(changes).toContain(change);
        bays.add(bay);
        kinds.add(change);
      }
      expect(bays.size).toBe(bayCount);
      expect(kinds.size).toBe(changes.length);
    }
  });

  test("cannot be seen by whoever missed the first look", () => {
    for (const number of rounds.keys()) {
      for (const seed of range(60)) {
        const { before, after } = drawSecret(createRandom(seed), number);
        for (const shelf of [before, after]) {
          for (const bay of range(bayCount)) {
            const from = bay * placesPerBay;
            const inBay = shelf.slice(from, from + placesPerBay);
            // Every bay has a gap anyway, and nothing in it twice.
            expect(inBay).toContain(undefined);
            const goods = inBay.filter(Boolean);
            expect(new Set(goods).size).toBe(goods.length);
          }
        }
      }
    }
  });
});

test("the emptiest bay is not the answer", () => {
  let foundCount = 0;
  let roundCount = 0;
  for (const [number, { changes }] of rounds.entries()) {
    if (!(changes as readonly string[]).includes("MISSING")) continue;
    for (const seed of range(200)) {
      const { after, bay, change } = drawSecret(createRandom(seed), number);
      if (change !== "MISSING") continue;
      const sizes = range(bayCount).map(
        (one) =>
          after.filter((good, place) => good && findBayOf(place) === one)
            .length,
      );
      const emptiest = Math.min(...sizes);
      const candidates = sizes.filter((size) => size === emptiest).length;
      roundCount++;
      if (sizes[bay] === emptiest) foundCount += 1 / candidates;
    }
  }
  expect(roundCount).toBeGreaterThan(200);
  // Much better than a guess, but far from knowing it.
  expect(foundCount / roundCount).toBeLessThan(0.62);
});

describe("pages learn", () => {
  test("only what everybody can see at that moment", () => {
    const { rules } = start();
    let pawns: readonly Pawn[] = rules.pawns;
    const { startsAt } = rules.details.round;
    const schedule = findSchedule(rules.details.round);
    const { closedAt, reopensAt, endsAt, leavesAt, nextStartsAt } = schedule;
    const known: Record<string, number[]> = {};
    for (let step = 1; step < nextStartsAt; step++) {
      pawns = rules.step(pawns, [], step);
      for (const key of Object.keys(rules.details)) {
        known[key] = [...(known[key] ?? []), step];
      }
    }
    const from = (first: number, end: number) =>
      range(end - first).map((passed) => first + passed);
    expect(known["before"]).toEqual(from(startsAt, closedAt));
    expect(known["after"]).toEqual(
      from(reopensAt, leavesAt + stocktaking.shutterSteps),
    );
    expect(known["solution"]).toEqual(from(endsAt, nextStartsAt));
    expect(Object.keys(known).toSorted()).toEqual([
      "after",
      "before",
      "places",
      "round",
      "scores",
      "solution",
    ]);
  });

  test("nothing about the solution from where the others stand", () => {
    // The same round twice, except for what happens behind the shutter.
    const watch = (seed: number) => {
      const draw = createRandom(7);
      const secret = createRandom(seed);
      let drawn = 0;
      const rules = createStocktakingRules({
        figureCount: 3,
        // The first three numbers decide who stands where.
        random: () => (drawn++ < 3 ? draw() : secret()),
      });
      const { endsAt } = findSchedule(rules.details.round);
      let pawns: readonly Pawn[] = rules.pawns;
      const shelves = new Set<string>();
      const seen = range(endsAt - 1).map((step) => {
        pawns = rules.step(pawns, [], step + 1);
        const { before, after, ...others } = rules.details;
        shelves.add(JSON.stringify([before, after]));
        return JSON.stringify([others, pawns]);
      });
      return { seen, shelves };
    };
    const [one, other] = [watch(1), watch(2)];
    expect(one.shelves).not.toEqual(other.shelves);
    expect(one.seen).toEqual(other.seen);
  });
});

describe("points", () => {
  test("go to those in front of the right bay, the first ones get more", () => {
    const game = start(6);
    game.passTo(game.schedule.reopensAt);
    const right = game.rightBay;
    for (const position of range(6)) game.place(position, wrongBay(right));
    game.passTo(game.step + 5);
    for (const position of [3, 1, 4, 0]) {
      game.place(position, right);
      game.passTo(game.step + 3);
    }
    game.passTo(game.schedule.endsAt - 1);
    expect(game.rules.details.scores).toEqual([0, 0, 0, 0, 0, 0]);
    game.passTo(game.schedule.endsAt);
    const { scores, solution } = game.rules.details;
    expect(scores).toEqual([1, 2, 0, 3, 1, 0]);
    expect(solution?.points).toEqual(scores);
  });

  test("are lost for whoever leaves, and coming back takes time", () => {
    const game = start(3);
    game.passTo(game.schedule.reopensAt);
    const right = game.rightBay;
    for (const position of range(3)) game.place(position, right);
    game.passTo(game.step + 10);
    game.place(0, wrongBay(right));
    game.place(1, wrongBay(right));
    game.passTo(game.step + 1);
    game.place(1, right);
    game.passTo(game.schedule.endsAt);
    expect(game.rules.details.scores).toEqual([0, points[1], points[0]]);
  });

  test("count double in the last round", () => {
    const game = start(2);
    const earned: number[] = [];
    while (!game.rules.isOver) {
      game.passTo(game.schedule.reopensAt);
      const right = game.rightBay;
      game.place(0, right);
      game.place(1, wrongBay(right));
      game.passTo(game.schedule.endsAt);
      earned.push(game.rules.details.solution?.points[0] ?? 0);
      game.passTo(game.schedule.nextStartsAt);
    }
    expect(earned).toEqual([3, 3, 3, 6]);
    expect(game.rules.rank()).toEqual([[0], [1]]);
    expect(game.step / stepsPerSecond).toBeLessThan(40);
  });

  test("do not depend on the connection", () => {
    const game = start(2);
    game.passTo(game.schedule.reopensAt);
    const right = game.rightBay;
    game.place(0, wrongBay(right));
    game.place(1, wrongBay(right));
    game.passTo(game.step + 20);
    // The second one arrives later, but also saw everything later.
    game.place(0, right);
    game.passTo(game.step + 1, [{ ...idle, seenStep: game.step - 1 }]);
    const late = { ...idle, seenStep: game.step - 6 };
    game.place(1, right);
    game.passTo(game.step + 1, [idle, late]);
    game.passTo(game.schedule.endsAt);
    expect(game.rules.details.scores).toEqual([points[1], points[0]]);
  });
});

describe("the ranking", () => {
  test("is shared by whoever has the same points and was as fast", () => {
    expect(start(3).rules.rank()).toEqual([[0, 1, 2]]);
    const game = start(4);
    game.passTo(game.schedule.reopensAt);
    const right = game.rightBay;
    for (const position of range(4)) game.place(position, wrongBay(right));
    game.passTo(game.step + 1);
    game.place(0, right);
    game.place(2, right);
    game.passTo(game.schedule.endsAt);
    expect(game.rules.rank()).toEqual([
      [0, 2],
      [1, 3],
    ]);
  });

  test("goes by speed if the points are equal", () => {
    const game = start(6);
    /** Two of them are the slowest ones and get the same, but not as fast. */
    game.passTo(game.schedule.reopensAt);
    const right = game.rightBay;
    for (const position of range(6)) game.place(position, wrongBay(right));
    for (const position of [5, 2, 3, 0]) {
      game.passTo(game.step + 5);
      game.place(position, right);
    }
    game.passTo(game.schedule.endsAt);
    const { scores } = game.rules.details;
    expect(scores[3]).toBe(scores[0]);
    expect(game.rules.rank()).toEqual([[5], [2], [3], [0], [1, 4]]);
  });
});

test("every place on the floor belongs to one bay", () => {
  for (const bay of range(bayCount)) {
    expect(findBay({ x: findBayCenter(bay) })).toBe(bay);
  }
  expect(findBay({ x: -100 })).toBe(0);
  expect(findBay({ x: 100 })).toBe(bayCount - 1);
});

test.each([2, 3, 4, 5, 6])("%i figures wait next to each other", (count) => {
  const { rules } = start(count, count);
  const details: StocktakingDetails = rules.details;
  expect(details.places.toSorted()).toEqual(range(count));
  const xs = rules.pawns.map(({ x }) => x).toSorted((a, b) => a - b);
  xs.forEach((x, index) => {
    expect(x).toBeCloseTo(-(xs.at(-1 - index) ?? 0));
    if (index > 0) expect(x - (xs[index - 1] ?? 0)).toBeGreaterThan(1);
  });
});
