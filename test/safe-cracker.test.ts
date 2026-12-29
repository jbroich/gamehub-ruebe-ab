import { describe, expect, test } from "vitest";
import {
  createCrackers,
  countWins,
  createSafeCrackerRules,
  findSafeInterval,
  findTremble,
  isCaught,
  readDial,
  readSpin,
  safeCracker,
  turnDials,
} from "../src/shared/minigames/safe-cracker.ts";
import { packPawn, unpackPawn } from "../src/shared/messages.ts";
import { idle, type Input, type Pawn } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

const { boltCount, breakSteps, finaleSteps, holdSteps, marks } = safeCracker;
const { catchReach, noticeable, tellReach, topSpeed } = safeCracker;
const range = (count: number) => Array.from({ length: count }, (_, i) => i);
const left: Input = { ...idle, x: -1 };
const right: Input = { ...idle, x: 1 };

function start(seed = 1) {
  const rules = createSafeCrackerRules({
    figureCount: 2,
    random: createRandom(seed),
  });
  let pawns: readonly Pawn[] = rules.pawns;
  let step = 0;
  const pass = (count: number, inputs: readonly Input[] = []) => {
    for (; count > 0; count--) pawns = rules.step(pawns, inputs, ++step);
  };
  const dialOf = (position: number) => readDial(pawns[position] as Pawn);
  const placeOf = (position: number) =>
    rules.details.catches[position === 0 ? 0 : 1] ?? undefined;
  /** Turns until the lock says something, and then right to that place. */
  const findPlace = (position: number) => {
    const press = (input: Input) =>
      pass(1, position === 0 ? [input] : [idle, input]);
    while (placeOf(position) === undefined) press(right);
    for (;;) {
      const missing = (placeOf(position) ?? 0) - dialOf(position);
      if (Math.abs(missing) < 1) break;
      press(missing > 0 ? right : left);
    }
  };
  return {
    rules,
    pass,
    dialOf,
    placeOf,
    findPlace,
    get step() {
      return step;
    },
    get pawns() {
      return pawns;
    },
    open(position: number) {
      findPlace(position);
      pass(holdSteps + 1);
    },
    /** One bolt after the other, until the door is open. */
    openSafe(position: number) {
      const { length } = rules.details.wins;
      while (rules.details.wins.length === length) this.open(position);
    },
  };
}

describe("a dial", () => {
  test("starts slowly, gets fast and stops at once", () => {
    let pawns = createCrackers();
    const moved: number[] = [];
    for (const step of range(20)) {
      const before = readDial(pawns[0] as Pawn);
      pawns = turnDials(pawns, [right], step);
      moved.push(readDial(pawns[0] as Pawn) - before);
    }
    expect(moved[0]).toBeLessThan(0.3);
    expect(readSpin(pawns[0] as Pawn)).toBe(topSpeed);
    const fast = readDial(pawns[0] as Pawn);
    pawns = turnDials(pawns, [idle], 21);
    expect(readDial(pawns[0] as Pawn)).toBe(fast);
    // The other way round, it has to start again.
    pawns = turnDials(turnDials(pawns, [right], 22), [left], 23);
    expect(readSpin(pawns[0] as Pawn)).toBeGreaterThan(-topSpeed / 2);
    // Nobody has touched the other one, and nobody has left their place.
    expect(pawns[1]).toEqual(createCrackers()[1]);
    expect(pawns.map(({ x, y, z }) => [x, y, z])).toEqual(
      createCrackers().map(({ x, y, z }) => [x, y, z]),
    );
  });

  test("moves less for a tap than the lock forgives", () => {
    let pawns = createCrackers();
    for (const step of range(3)) pawns = turnDials(pawns, [right], step);
    const tap = readDial(pawns[0] as Pawn);
    expect(tap).toBeGreaterThan(0.5);
    expect(tap).toBeLessThan(2 * Math.min(...catchReach));
  });

  test("is the same on both sides of the connection", () => {
    const random = createRandom(3);
    let here = createCrackers();
    let there = createCrackers();
    for (const step of range(600)) {
      const draw = () => ({ ...idle, x: Math.floor(random() * 3) - 1 });
      const inputs = [draw(), draw()];
      here = turnDials(here, inputs, step);
      there = turnDials(there, inputs, step).map((pawn) =>
        unpackPawn(JSON.parse(JSON.stringify(packPawn(pawn)))),
      );
      expect(there).toEqual(here);
    }
  });
});

describe("a bolt", () => {
  test("springs open where the dial stands still long enough", () => {
    const game = start();
    game.findPlace(0);
    expect(isCaught(game.dialOf(0), game.placeOf(0) ?? 999, 0)).toBe(true);
    game.pass(holdSteps - 1);
    expect(game.rules.details.opened[0]?.count).toBe(0);
    game.pass(1);
    expect(game.rules.details.opened).toEqual([
      { count: 1, at: game.step },
      { count: 0, at: 0 },
    ]);
    // The next one is somewhere else.
    expect(game.placeOf(0)).toBeUndefined();
  });

  test("stays where it is if the dial only passes or stops next to it", () => {
    const game = start();
    game.findPlace(0);
    // Back and forth, but never still
    for (const _ of range(20)) game.pass(1, [right]);
    for (const _ of range(20)) game.pass(1, [left]);
    expect(game.rules.details.opened[0]?.count).toBe(0);
    game.pass(40);
    const missing = Math.abs(game.dialOf(0) - (game.placeOf(0) ?? 999));
    const isNextToIt = missing > (catchReach[0] ?? 0);
    expect(game.rules.details.opened[0]?.count).toBe(isNextToIt ? 0 : 1);
  });

  test("comes back with every turn of the dial, in both directions", () => {
    for (const input of [left, right]) {
      const game = start(4);
      const places = new Set<number>();
      for (const _ of range(300)) {
        game.pass(1, [input]);
        const place = game.placeOf(0);
        if (place !== undefined) places.add(place);
      }
      expect(places.size).toBeGreaterThan(2);
      const onDial = [...places].map((p) => ((p % marks) + marks) % marks);
      expect(new Set(onDial).size).toBe(1);
    }
  });
});

describe("a page learns", () => {
  test("where it catches only shortly before the needle shows it", () => {
    for (const seed of range(20)) {
      const game = start(seed);
      for (const _ of range(150)) {
        game.pass(1, [right, left]);
        for (const position of range(2)) {
          const catchesAt = game.placeOf(position);
          if (catchesAt === undefined) continue;
          const distance = Math.abs(catchesAt - game.dialOf(position));
          expect(distance).toBeLessThanOrEqual(tellReach);
        }
      }
    }
    // Between hearing of it and seeing it, a dial needs a quarter of a second.
    const steps = ((tellReach - Math.min(...noticeable)) / topSpeed) * 30;
    expect(steps).toBeLessThan(10);
  });

  test("nothing about a place that nobody has turned to yet", () => {
    const watch = (seed: number) => {
      const game = start(seed);
      // Not far enough to come close to anything.
      return range(4).map(() => {
        game.pass(1, [right, left]);
        return JSON.stringify([game.rules.details, game.pawns]);
      });
    };
    expect(watch(1)).toEqual(watch(2));
  });

  test("how strong it trembles from how close it is", () => {
    noticeable.forEach((reach, round) => {
      expect(findTremble(50, 50, round)).toBe(1);
      expect(findTremble(50 + reach, 50, round)).toBe(0);
      expect(findTremble(50 - reach / 2, 50, round)).toBeCloseTo(0.5);
    });
    // The first one forgives the most.
    expect(findTremble(58, 50, 0)).toBeGreaterThan(findTremble(58, 50, 2));
    expect(isCaught(52, 50, 0)).toBe(true);
    expect(isCaught(52, 50, 2)).toBe(false);
  });

  test("whoever needs a third of a second still stops where it trembles", () => {
    const late = 0.35 * topSpeed;
    // It begins to tremble that far before the place, and ends behind it.
    expect(late).toBeLessThan(2 * (noticeable[0] ?? 0));
    expect(late).toBeLessThan(2 * (noticeable[1] ?? 0));
  });
});

describe("a round", () => {
  test("ends with the last bolt, and then the next two safes come", () => {
    const game = start(5);
    game.open(0);
    game.openSafe(1);
    const { wins } = game.rules.details;
    expect(wins).toMatchObject([{ winner: 1, reason: "OPEN" }]);
    expect(game.rules.isOver).toBe(false);
    // Nobody can turn anything for a moment, and everybody sees the lamps.
    const dials = [0, 1].map(game.dialOf);
    const wonAt = wins[0]?.step ?? 0;
    game.pass(wonAt + breakSteps - game.step - 1, [right, right]);
    expect([0, 1].map(game.dialOf)).toEqual(dials);
    expect(game.rules.details.opened[1]?.count).toBe(boltCount);
    expect(game.rules.details.catches).toEqual([null, null]);
    game.pass(1);
    expect(game.rules.details.opened.map(({ count }) => count)).toEqual([0, 0]);
    game.pass(5, [right, right]);
    expect(game.dialOf(0)).toBeGreaterThan(dials[0] ?? Infinity);
  });

  test("ends in any case, and then more bolts win", () => {
    const game = start(6);
    game.open(0);
    game.pass(safeCracker.longestSteps - game.step);
    const [win] = game.rules.details.wins;
    expect(win).toMatchObject({ winner: 0, reason: "TIME" });
  });

  test("goes to whoever had them earlier if both have the same", () => {
    const game = start(7);
    game.open(1);
    game.open(0);
    game.pass(safeCracker.longestSteps - game.step);
    const [win] = game.rules.details.wins;
    expect(win).toMatchObject({ winner: 1, reason: "TIME" });
  });

  test("is left to chance if nobody has touched anything", () => {
    const winners = range(12).map((seed) => {
      const game = start(seed);
      game.pass(safeCracker.longestSteps);
      const [win] = game.rules.details.wins;
      expect(win?.reason).toBe("LOT");
      return win?.winner;
    });
    expect(new Set(winners)).toEqual(new Set([0, 1]));
  });
});

test("two safes win, also after the first one was lost", () => {
  const game = start(8);
  for (const position of [1, 0, 0]) {
    game.openSafe(position);
    const { wins } = game.rules.details;
    expect(game.rules.isOver).toBe(false);
    if (wins.length === 3) break;
    game.pass(breakSteps);
    expect(findSafeInterval(wins, game.step + 1)).toBeUndefined();
  }
  const { wins } = game.rules.details;
  expect(countWins(wins)).toEqual([2, 1]);
  // Everybody sees the open door before the ranking covers it.
  const last = wins.at(-1)?.step ?? 0;
  game.pass(last + finaleSteps - game.step - 1);
  expect(game.rules.isOver).toBe(false);
  game.pass(1);
  expect(game.rules.isOver).toBe(true);
  expect(game.rules.rank()).toEqual([[0], [1]]);
});

test("there are only two safes", () => {
  const random = createRandom(1);
  expect(() => createSafeCrackerRules({ figureCount: 3, random })).toThrow();
});
