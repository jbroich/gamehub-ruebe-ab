import { describe, expect, test } from "vitest";
import {
  countPoints,
  createRiggedScalesRules,
  createScalesMove,
  distort,
  findError,
  findWeight,
  goodsKinds,
  countHeld,
  isOpen,
  readPointer,
  countResting,
  riggedScales,
  type ScalesRound,
  weigh,
} from "../src/shared/minigames/rigged-scales.ts";
import { idle, type Pawn } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { badConnection, World } from "./network.ts";

const range = (count: number) =>
  Array.from({ length: count }, (_, index) => index);

/** How long everybody holds the key in a round, or nothing at all. */
type Plan = (round: ScalesRound, position: number) => number;

function openShop({ seed = 1, figureCount = 3 } = {}) {
  const rules = createRiggedScalesRules({
    figureCount,
    random: createRandom(seed),
  });
  let pawns = rules.pawns;
  let step = 0;
  const shop = {
    rules,
    now: () => step,
    pawns: () => pawns,
    details: () => rules.details,
    round: () => rules.details.rounds.at(-1) as ScalesRound,
    pass(count = 1, isDown: (position: number) => boolean = () => false) {
      for (; count > 0; count--) {
        step++;
        const inputs = pawns.map((_, position) => ({
          ...idle,
          jump: isDown(position),
        }));
        pawns = rules.step(pawns, inputs, step);
      }
    },
    passUntilOpen() {
      while (!isOpen(shop.round(), step + 1)) shop.pass();
    },
    /** Everybody fills as planned, until the results are there. */
    playRound(plan: Plan) {
      shop.passUntilOpen();
      const round = shop.round();
      const { length } = rules.details.results;
      const goals = pawns.map((_, position) => plan(round, position));
      const startsAt = step;
      while (rules.details.results.length === length) {
        shop.pass(1, (position) => step - startsAt <= (goals[position] ?? 0));
      }
      return { round, result: rules.details.results.at(-1) };
    },
  };
  return shop;
}

/** For how long the key has to be down to get at least this much. */
function holdFor({ goods }: ScalesRound, grams: number): number {
  let held = 0;
  while (weigh(goods, held) < grams) held++;
  return held;
}

describe("a round", () => {
  test("is announced alone, and nothing says what comes after it", () => {
    for (const seed of range(6)) {
      const shop = openShop({ seed });
      while (!shop.rules.isOver) {
        shop.pass();
        const { rounds, results, ...others } = shop.details();
        expect(Object.keys(others)).toEqual(["figureCount"]);
        for (const { from } of rounds) {
          expect(from).toBeLessThanOrEqual(shop.now());
        }
        expect(rounds.length - results.length).toBeLessThanOrEqual(1);
      }
      expect(shop.details().results).toHaveLength(riggedScales.roundCount);
    }
  });

  test("belongs to whoever is closest, and too much is worse", () => {
    const shop = openShop({ seed: 4 });
    const { target } = shop.round();
    const { result } = shop.playRound((round, position) =>
      holdFor(round, target + [-90, 60, -300][position]!),
    );
    const [under = 0, over = 0] = result?.weights ?? [];
    expect(under).toBeLessThan(target);
    expect(over).toBeGreaterThan(target);
    expect(findError(over, target)).toBe(2 * (over - target));
    const winner = findError(under, target) < findError(over, target) ? 0 : 1;
    expect(result?.winners).toEqual([winner]);
    expect(findError(target - 50, target)).toBeLessThan(
      findError(target + 30, target),
    );
  });

  test("is over for whoever lets go, and nobody gets a second try", () => {
    const shop = openShop({ seed: 2 });
    shop.passUntilOpen();
    shop.pass(20, (position) => position === 0);
    shop.pass(1);
    const [pawn] = shop.pawns() as [Pawn];
    expect(countHeld(pawn)).toBe(20);
    expect(countResting(pawn)).toBeGreaterThan(0);
    shop.pass(10, (position) => position === 0);
    expect(countHeld(shop.pawns()[0] as Pawn)).toBe(20);
  });

  test("forgives a key that was only touched", () => {
    const shop = openShop({ seed: 2 });
    shop.passUntilOpen();
    shop.pass(riggedScales.shortestHold - 1, (position) => position === 0);
    shop.pass(3);
    expect(countHeld(shop.pawns()[0] as Pawn)).toBe(0);
    shop.pass(20, (position) => position === 0);
    expect(countHeld(shop.pawns()[0] as Pawn)).toBe(20);
  });

  test("tips over with far too much, and does not begin too early", () => {
    const shop = openShop({ seed: 3 });
    shop.pass(10, () => true);
    expect(countHeld(shop.pawns()[0] as Pawn)).toBe(0);
    const { result } = shop.playRound((round, position) =>
      position === 0 ? 1000 : holdFor(round, round.target * 0.9),
    );
    expect(result?.weights[0]).toBeUndefined();
    expect(result?.winners).toEqual([1, 2]);
  });

  test("has no winner if nobody fills anything", () => {
    const shop = openShop();
    const { result } = shop.playRound(() => -1);
    expect(result?.winners).toEqual([]);
  });

  test("starts with empty scales every time", () => {
    const shop = openShop({ seed: 5 });
    shop.playRound((round) => holdFor(round, round.target * 0.8));
    const { length } = shop.details().rounds;
    while (shop.details().rounds.length === length) shop.pass();
    shop.pass();
    for (const pawn of shop.pawns()) {
      expect(countHeld(pawn)).toBe(0);
      expect(countResting(pawn)).toBe(0);
    }
  });
});

describe("the pointer", () => {
  const round: ScalesRound = {
    from: 0,
    target: 1000,
    goods: "SAND",
    fault: { kind: "NONE" },
  };
  const hold = (steps: number, resting = 0): Pawn => ({
    ...(openShop().rules.pawns[0] as Pawn),
    heldSteps: steps,
    freeSteps: resting,
  });

  test("is always late, but tells the truth in the end", () => {
    const pawn = hold(40);
    const weight = findWeight(pawn, round) ?? 0;
    expect(readPointer(pawn, round)).toBeLessThan(weight - 100);
    expect(readPointer(hold(40, 30), round)).toBe(weight);
  });

  test("lies in the way that everybody can see", () => {
    expect(distort(500, { kind: "STONE", grams: 300 })).toBe(800);
    expect(distort(500, { kind: "BALLOON", grams: 300 })).toBe(200);
    expect(distort(100, { kind: "BALLOON", grams: 300 })).toBe(0);
    expect(distort(740, { kind: "GUM", grams: 250 })).toBe(500);
  });

  test("shows every fault once in a game, after a round without any", () => {
    for (const seed of range(10)) {
      const shop = openShop({ seed });
      while (!shop.rules.isOver) shop.pass();
      const { rounds } = shop.details();
      const kinds = rounds.map(({ fault }) => fault.kind);
      expect(kinds[0]).toBe("NONE");
      expect(kinds.toSorted()).toEqual(["BALLOON", "GUM", "NONE", "STONE"]);
      expect(new Set(rounds.map(({ goods }) => goods)).size).toBe(3);
    }
  });
});

test("all goods get to every target before the chute closes", () => {
  const { targets, collapse, opening } = riggedScales;
  for (const goods of goodsKinds) {
    expect(weigh(goods, 0)).toBe(0);
    expect(weigh(goods, opening)).toBeGreaterThan(targets.most);
    const steps = range(opening).filter((held) => {
      const grams = weigh(goods, held);
      return grams > targets.least * 0.95 && grams <= targets.least * collapse;
    });
    // Enough different weights around the smallest target.
    expect(steps.length).toBeGreaterThan(8);
  }
});

test("points decide who wins, and then who missed by less", () => {
  const shop = openShop({ seed: 8, figureCount: 4 });
  const shares = [0.97, 0.9, 0.6, 0.8];
  while (!shop.rules.isOver) {
    if (shop.round().endsAt !== undefined) shop.pass();
    else {
      shop.playRound((round, position) =>
        holdFor(round, round.target * (shares[position] ?? 0)),
      );
    }
  }
  const { results, figureCount } = shop.details();
  expect(countPoints(results, figureCount)).toEqual([4, 0, 0, 0]);
  expect(shop.rules.rank()).toEqual([[0], [1], [3], [2]]);
});

test.each([2, 3, 4, 5, 6])("%i figures have a scale each", (count) => {
  const { pawns } = openShop({ figureCount: count }).rules;
  expect(pawns).toHaveLength(count);
  const places = pawns.map(({ x }) => x);
  expect(places.reduce((sum, x) => sum + x, 0)).toBeCloseTo(0);
  expect(new Set(places).size).toBe(count);
});

test("a slow connection fills exactly what the player saw", () => {
  const rules = createRiggedScalesRules({
    figureCount: 2,
    random: createRandom(3),
  });
  const quick = { delayMs: 8, jitterMs: 3, slowShare: 0, slowMs: 0 };
  const world = new World({
    starts: rules.pawns.map(({ x, z }) => ({ x, z })),
    arena: {
      server: rules.step,
      page: () => createScalesMove(() => rules.details.rounds),
    },
    conditions: [quick, badConnection],
    seed: 7,
  });
  /** What everybody had on their own screen, for every round. */
  const shown = [0, 1].map(() => new Map<number, number>());
  const isDown = [false, false];
  world.onFrame = (player) => {
    const { rounds } = rules.details;
    const round = rounds.at(-1);
    const own = world.pages[player]?.mirror.visibleSteps.own ?? 0;
    const pawn = world.pages[player]?.mirror.show()[player];
    if (!round || !pawn || own <= round.from + 2) return;
    const held = countHeld(pawn);
    // They let go once their own screen shows this much.
    const isEnough = weigh(round.goods, held) >= round.target * 0.9;
    isDown[player] = isOpen(round, own) && !isEnough;
    if (countResting(pawn) > 3) shown[player]?.set(round.from, held);
  };
  world.readInput = (player) => ({ ...idle, jump: isDown[player] ?? false });
  while (!rules.isOver) world.run(100);
  const { rounds, results } = rules.details;
  expect(results).toHaveLength(riggedScales.roundCount);
  rounds.forEach(({ from, goods }, number) => {
    for (const player of [0, 1]) {
      const held = shown[player]?.get(from) ?? 0;
      const weight = results[number]?.weights[player] ?? 0;
      expect(weight, `player ${player}`).toBe(weigh(goods, held));
    }
  });
});
