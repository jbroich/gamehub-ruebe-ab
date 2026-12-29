import { describe, expect, test } from "vitest";
import {
  countPoints,
  createRiggedScalesRules,
  createScalesMove,
  distort,
  type Fault,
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
import { idle, type Pawn, stepsPerSecond } from "../src/shared/movement.ts";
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

  test("belongs to whoever is closest, above or below", () => {
    const shop = openShop({ seed: 4 });
    const { target } = shop.round();
    const { result } = shop.playRound((round, position) =>
      holdFor(round, target + [-90, 60, -300][position]!),
    );
    const [under = 0, over = 0] = result?.weights ?? [];
    expect(under).toBeLessThan(target);
    expect(over).toBeGreaterThan(target);
    expect(result?.winners).toEqual([1]);
    expect(findError(target - 50, target)).toBe(50);
    expect(findError(target + 50, target)).toBe(50);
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

test("a stone or a balloon gets more time to be understood", () => {
  const shop = openShop({ seed: 6 });
  while (!shop.rules.isOver) {
    const before = shop.details().rounds.length;
    const { from, fault } = shop.round();
    shop.passUntilOpen();
    const seconds = (shop.now() - from) / stepsPerSecond;
    expect(seconds).toBeCloseTo(fault.kind === "NONE" ? 2.4 : 3.8);
    shop.playRound((round) => holdFor(round, round.target));
    while (!shop.rules.isOver && shop.details().rounds.length === before) {
      shop.pass();
    }
  }
});

describe("the pointer", () => {
  const round: ScalesRound = {
    from: 0,
    target: 1000,
    goods: "SAND",
    fault: { kind: "NONE" },
  };
  const hold = (steps: number): Pawn => ({
    ...(openShop().rules.pawns[0] as Pawn),
    heldSteps: steps,
    freeSteps: 0,
  });

  test("shows what is on the scale, and by how much it lies", () => {
    const pawn = hold(40);
    const weight = findWeight(pawn, round) ?? 0;
    expect(readPointer(pawn, round)).toBe(weight);
    const stone: Fault = { kind: "STONE", grams: 300 };
    expect(readPointer(pawn, { ...round, fault: stone })).toBe(weight + 300);
    expect(distort(500, { kind: "BALLOON", grams: 300 })).toBe(200);
    // An empty scale already shows everybody what the balloon does.
    expect(distort(0, { kind: "BALLOON", grams: 300 })).toBe(-300);
  });

  // The owner thought that all of it was only guessing.
  test("is honest at first, and then lies in both ways", () => {
    for (const seed of range(20)) {
      const shop = openShop({ seed });
      while (!shop.rules.isOver) shop.pass();
      const { rounds } = shop.details();
      const kinds = rounds.map(({ fault }) => fault.kind);
      expect(kinds[0]).toBe("NONE");
      expect(rounds[0]?.goods).toBe("SAND");
      expect(new Set(kinds)).toEqual(new Set(["NONE", "STONE", "BALLOON"]));
      for (const { target, fault } of rounds) {
        // Nobody can add up anything else in two seconds.
        expect(target % 100).toBe(0);
        if (fault.kind !== "NONE") expect(fault.grams % 100).toBe(0);
        // Whoever forgets the balloon has far too much, but not always all of it.
        expect(target + distort(0, fault)).toBeLessThan(riggedScales.fullDial);
        expect(target + distort(0, fault)).toBeGreaterThan(300);
      }
    }
  });

  test("lets whoever adds up hit the target", () => {
    const shop = openShop({ seed: 7, figureCount: 2 });
    while (!shop.rules.isOver) {
      if (shop.round().endsAt !== undefined) shop.pass();
      else {
        // The first one knows what to read, the second one what is wanted.
        const { round: known, result } = shop.playRound((round, position) => {
          const wanted = position === 0 ? 0 : -distort(0, round.fault);
          return holdFor(round, round.target + wanted);
        });
        const errors = result?.weights.map((one) =>
          findError(one, known.target),
        );
        expect(errors?.[0]).toBeLessThan(40);
        if (known.fault.kind === "NONE") continue;
        expect(errors?.[1]).toBeGreaterThan(150);
        expect(result?.winners).toEqual([0]);
      }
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
