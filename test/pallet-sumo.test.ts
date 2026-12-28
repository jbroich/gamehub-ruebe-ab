import { describe, expect, test } from "vitest";
import {
  createPalletSumoRules,
  Pallet,
  palletSumo,
  type PalletSumoDetails,
} from "../src/shared/minigames/pallet-sumo.ts";
import {
  bodyRadius,
  hasFallen,
  idle,
  type Input,
  type Pawn,
  stepsPerSecond,
} from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { range } from "./duel.ts";
import { badConnection, World } from "./network.ts";

function startDuel(seed = 1) {
  const rules = createPalletSumoRules({
    figureCount: 2,
    random: createRandom(seed),
  });
  let pawns = rules.pawns;
  let step = 0;
  const detailsOf = () => rules.details as PalletSumoDetails;
  return {
    rules,
    details: detailsOf,
    pawnOf: (position: number) => pawns[position] as Pawn,
    now: () => step,
    /** Puts somebody somewhere else, without moving the other one. */
    place(position: number, changes: Partial<Pawn>) {
      pawns = pawns.map((pawn, index) =>
        index === position ? { ...pawn, ...changes } : pawn,
      );
    },
    pass(count: number, inputs: Partial<Input>[] = []) {
      for (; count > 0; count--) {
        const complete = [0, 1].map((at) => ({ ...idle, ...inputs[at] }));
        pawns = rules.step(pawns, complete, ++step);
      }
    },
    passUntil(isReached: () => boolean) {
      while (!isReached()) {
        if (step > 60 * stepsPerSecond) throw new Error("This never happens");
        this.pass(1);
      }
    },
  };
}

const isOver = ({ rules }: ReturnType<typeof startDuel>) => rules.isOver;
/** Outside of the pallet, whatever is left of it. */
const beyond = { x: 5, z: 0 };

describe("the pallet", () => {
  test("carries both at the start, as far from the edge as from each other", () => {
    const { rules } = startDuel();
    const [left, right] = rules.pawns as [Pawn, Pawn];
    expect(left.x).toBe(-right.x);
    // The first one stands where its card is.
    expect(left.x).toBeLessThan(0);
    expect([left.facingX, right.facingX]).toEqual([1, -1]);
    expect(rules.details).toEqual({ breaks: [], baths: [0, 0] });
  });

  test("loses planks from both sides, until only the middle is left", () => {
    const pallet = new Pallet({
      breaks: [
        { side: "LEFT", step: 10 },
        { side: "RIGHT", step: 20 },
        { side: "RIGHT", step: 30 },
        { side: "FRONT", step: 40 },
        { side: "BACK", step: 50 },
      ],
      baths: [0, 0],
    });
    const { plankWidth, plankCount, halfLength } = palletSumo;
    const edgesAt = (step: number) => {
      const { center, halfWidth, halfDepth } = pallet.arenaAt(step);
      return [
        center.x - halfWidth,
        center.x + halfWidth,
        center.z - halfDepth,
        center.z + halfDepth,
      ].map((edge) => Math.round(edge * 100) / 100);
    };
    const half = (plankWidth * plankCount) / 2;
    const stump = palletSumo.stumpHalfLength;
    expect(edgesAt(9)).toEqual([-half, half, -halfLength, halfLength]);
    expect(edgesAt(10)).toEqual([
      -half + plankWidth,
      half,
      -halfLength,
      halfLength,
    ]);
    expect(edgesAt(30)[1]).toBeCloseTo(half - 2 * plankWidth);
    expect(edgesAt(40).slice(2)).toEqual([-halfLength, stump]);
    expect(edgesAt(50).slice(2)).toEqual([-stump, stump]);
    expect(pallet.countPlanks(50)).toBe(plankCount - 3);
  });

  test("has no room for two in the end", () => {
    const { plankWidth, stumpHalfLength } = palletSumo;
    const longest = Math.hypot(plankWidth, 2 * stumpHalfLength);
    expect(longest).toBeLessThan(2 * bodyRadius);
  });

  test("announces every break, but only once it can be seen", () => {
    for (const seed of range(20)) {
      const duel = startDuel(seed);
      let known = 0;
      while (!duel.rules.isOver) {
        duel.pass(1);
        const { breaks } = duel.details();
        const news = breaks.slice(known);
        for (const { step } of news) {
          expect(step - duel.now()).toBe(palletSumo.announcedSteps);
        }
        known = Math.max(known, breaks.length);
      }
      expect(known).toBeGreaterThan(4);
    }
  });

  test("never lets one side wait much longer than the other", () => {
    const firstSides = new Set<string | undefined>();
    for (const seed of range(30)) {
      const duel = startDuel(seed);
      duel.passUntil(() => isOver(duel));
      let difference = 0;
      const { breaks } = duel.details();
      firstSides.add(breaks[0]?.side);
      for (const { side } of breaks) {
        if (side === "LEFT") difference--;
        if (side === "RIGHT") difference++;
        expect(Math.abs(difference)).toBeLessThanOrEqual(1);
      }
    }
    expect(firstSides).toEqual(new Set(["LEFT", "RIGHT"]));
  });
});

describe("whoever falls off", () => {
  test("gets back once, on the side where the other one is not", () => {
    const duel = startDuel();
    duel.place(1, { x: 1 });
    duel.place(0, beyond);
    duel.pass(1);
    expect(hasFallen(duel.pawnOf(0))).toBe(true);
    expect(duel.details().baths).toEqual([1, 0]);
    expect(duel.rules.isOver).toBe(false);
    let waited = 0;
    while (hasFallen(duel.pawnOf(0))) {
      duel.pass(1);
      expect(waited++).toBeLessThan(1.5 * stepsPerSecond);
    }
    const { y, x } = duel.pawnOf(0);
    expect(y).toBeGreaterThan(palletSumo.dropHeight - 0.1);
    expect(x).toBeLessThan(0);
    duel.pass(20);
    expect(duel.pawnOf(0).y).toBe(0);
  });

  test("has lost after the second time", () => {
    const duel = startDuel();
    for (const baths of [1, 2]) {
      duel.place(1, { x: 0, z: 0, y: 0 });
      duel.place(0, { ...beyond, y: 0 });
      duel.pass(1);
      expect(duel.details().baths).toEqual([baths, 0]);
      expect(duel.rules.isOver).toBe(baths === 2);
    }
    expect(duel.rules.rank()).toEqual([[1], [0]]);
    expect(duel.details().loser).toBe(0);
    duel.pass(3 * stepsPerSecond);
    expect(hasFallen(duel.pawnOf(0))).toBe(true);
  });

  test("does not get back onto the last planks", () => {
    const duel = startDuel();
    // Whoever is still in the air falls nowhere.
    duel.passUntil(() => {
      duel.place(0, { x: 0, y: 1, velocityY: 0 });
      duel.place(1, { x: 0, y: 1, velocityY: 0, z: 1.2 });
      const { pallet } = duel.rules;
      return pallet.countPlanks(duel.now()) < palletSumo.fewestPlanks;
    });
    duel.place(0, { ...beyond, y: 0 });
    duel.pass(1);
    expect(duel.details().baths).toEqual([1, 0]);
    expect(duel.rules.rank()).toEqual([[1], [0]]);
  });

  test("takes nobody along who has already won", () => {
    const duel = startDuel();
    for (let bath = 0; bath < palletSumo.mostBaths; bath++) {
      duel.place(0, { ...beyond, y: 0 });
      duel.pass(1);
    }
    // The other one leaves the pallet as well, but too late to lose.
    duel.place(1, { x: -4.4, y: 0 });
    duel.pass(30);
    const winner = duel.pawnOf(1);
    expect(duel.rules.rank()).toEqual([[1], [0]]);
    expect(winner.y).toBe(0);
    const { center, halfWidth } = duel.rules.pallet.arenaAt(duel.now());
    expect(Math.abs(winner.x - center.x)).toBeLessThanOrEqual(halfWidth);
  });

  test("in the same step as the other one loses if they were further out", () => {
    const fallTogether = (first: number, second: number, seed = 1) => {
      const duel = startDuel(seed);
      for (const x of [first, second]) {
        const position = x === first ? 0 : 1;
        duel.place(position, { x: 50, y: 0 });
        duel.pass(1);
        duel.place(position, { x: 0, y: 1, z: position * 1.5 });
      }
      duel.place(0, { x: first, y: 0, z: 0 });
      duel.place(1, { x: second, y: 0, z: 0 });
      duel.pass(1);
      expect(duel.rules.isOver).toBe(true);
      return duel.rules.rank();
    };
    expect(fallTogether(-4.5, 4.4)).toEqual([[1], [0]]);
    expect(fallTogether(-4.2, 4.4)).toEqual([[0], [1]]);
    // Exactly the same, so nobody is always the lucky one.
    const winners = range(12).map(
      (seed) => fallTogether(-4.4, 4.4, seed)[0]?.[0],
    );
    expect(new Set(winners)).toEqual(new Set([0, 1]));
  });
});

describe("waiting is no way to a draw", () => {
  test("if nobody does anything, somebody still falls twice", () => {
    const losers = new Set<number | undefined>();
    for (const seed of range(40)) {
      const duel = startDuel(seed);
      duel.passUntil(() => isOver(duel));
      expect(duel.now()).toBeLessThan(10 * stepsPerSecond);
      expect(duel.rules.rank()).toHaveLength(2);
      losers.add(duel.details().loser);
    }
    expect(losers).toEqual(new Set([0, 1]));
  });

  test("if both only want to stay in the middle, it is over after 11 seconds", () => {
    for (const seed of range(40)) {
      const duel = startDuel(seed);
      while (!duel.rules.isOver) {
        const { center } = duel.rules.pallet.arenaAt(duel.now() + 40);
        const goHome = (position: number, offset: number) => {
          const { x, z } = duel.pawnOf(position);
          return {
            x: Math.sign(Math.round((center.x - x) * 4)),
            z: Math.sign(Math.round((center.z + offset - z) * 4)),
          };
        };
        duel.pass(1, [goHome(0, -0.5), goHome(1, 0.5)]);
        expect(duel.now()).toBeLessThan(11 * stepsPerSecond);
      }
      expect(duel.rules.rank()).toHaveLength(2);
    }
  });
});

test("nothing breaks anymore once it is decided", () => {
  const duel = startDuel(4);
  duel.passUntil(() => isOver(duel));
  const { breaks } = duel.details();
  duel.pass(3 * stepsPerSecond);
  expect(duel.details().breaks).toEqual(breaks);
  expect(breaks.at(-1)?.step).toBeLessThan(duel.now());
});

test("the same pallet can be played on both sides of the network", () => {
  const duel = startDuel(9);
  const page = new Pallet(duel.details());
  let pawns = duel.rules.pawns;
  while (!duel.rules.isOver) {
    const before = [duel.pawnOf(0), duel.pawnOf(1)];
    duel.pass(1);
    page.details = duel.details();
    pawns = page.move(before, [idle, idle], duel.now());
    if (!duel.rules.isOver) {
      expect(pawns).toEqual([duel.pawnOf(0), duel.pawnOf(1)]);
    }
  }
});

test("over a slow connection, every page sees the same bath and the same return", () => {
  const rules = createPalletSumoRules({
    figureCount: 2,
    random: createRandom(5),
  });
  const world = new World({
    starts: rules.pawns.map(({ x, z }) => ({ x, z })),
    arena: {
      server: rules.step,
      // Everything a page hears about the pallet comes long before it matters.
      page: () => (pawns, inputs, step) => {
        const page = new Pallet(rules.details as PalletSumoDetails);
        return page.move(pawns, inputs, step);
      },
    },
    conditions: badConnection,
    // The first one runs into the water as soon as it can, the other one waits.
    readInput: (player) => ({ ...idle, x: player === 0 ? -1 : 0 }),
  });
  const heights = [0, 1].map(() => new Set<string>());
  world.onFrame = (player) => {
    const y = world.shownBy(player)[0]?.y ?? 0;
    const place = y < -2.4 ? "WATER" : y > 1.5 ? "HOOK" : "PALLET";
    heights[player]?.add(place);
  };
  while (!rules.isOver) world.run(100);
  world.readInput = () => idle;
  world.run(1500);
  for (const seen of heights) {
    expect([...seen]).toEqual(["PALLET", "WATER", "HOOK"]);
  }
  for (const player of [0, 1]) {
    expect(world.shownBy(player)).toEqual(world.room.pawns);
  }
  expect(rules.rank()).toEqual([[1], [0]]);
});

test("only two fit on it", () => {
  const random = createRandom(1);
  expect(() => createPalletSumoRules({ figureCount: 3, random })).toThrow();
});
