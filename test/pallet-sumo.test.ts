import { describe, expect, test } from "vitest";
import {
  countPoints,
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
    expect(rules.details).toEqual({ breaks: [], falls: [] });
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
      falls: [],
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
      const announced = new Set<number>();
      while (!duel.rules.isOver) {
        duel.pass(1);
        for (const { step } of duel.details().breaks) {
          if (announced.has(step)) continue;
          expect(step - duel.now()).toBe(palletSumo.announcedSteps);
          announced.add(step);
        }
      }
      expect(announced.size).toBeGreaterThan(8);
    }
  });

  test("never lets one side wait much longer than the other", () => {
    const firstSides = new Set<string | undefined>();
    for (const seed of range(30)) {
      const duel = startDuel(seed);
      duel.passUntil(() => duel.details().falls.length > 0);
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

const { breakSteps, dropSteps, finaleSteps, repairSteps, startX } = palletSumo;

describe("whoever falls off", () => {
  test("gives the other one a point, and both begin again on a new pallet", () => {
    const duel = startDuel();
    duel.passUntil(() => duel.details().breaks.length > 1);
    duel.pass(palletSumo.announcedSteps);
    const { pallet } = duel.rules;
    expect(pallet.countPlanks(duel.now())).toBeLessThan(palletSumo.plankCount);
    duel.place(1, { x: 0, y: 0 });
    duel.place(0, { ...beyond, y: 0 });
    duel.pass(1);
    expect(countPoints(duel.details().falls)).toEqual([0, 1]);
    expect(duel.rules.isOver).toBe(false);
    duel.pass(repairSteps);
    expect(pallet.countPlanks(duel.now())).toBe(palletSumo.plankCount);
    expect(hasFallen(duel.pawnOf(0))).toBe(true);
    duel.pass(dropSteps - repairSteps);
    // From up there, onto their own place.
    expect(duel.pawnOf(0).y).toBeGreaterThan(palletSumo.dropHeight - 0.1);
    duel.pass(breakSteps - dropSteps);
    for (const [position, side] of [-1, 1].entries()) {
      const { x, y, z, facingX } = duel.pawnOf(position);
      expect(x).toBeCloseTo(side * startX, 1);
      expect([y, facingX]).toEqual([0, -side]);
      expect(z).toBeCloseTo(0, 1);
    }
  });

  test("has time to get up, and nobody can do anything until then", () => {
    const duel = startDuel();
    duel.place(0, beyond);
    duel.pass(1);
    // Runs towards the water with all their might.
    const run = { x: 1, shove: true };
    duel.pass(breakSteps, [{ x: -1 }, run]);
    expect(duel.pawnOf(1).x).toBeCloseTo(startX, 1);
    expect(duel.pawnOf(1).shoveCoolDownSteps).toBe(0);
    duel.pass(5, [{ x: -1 }, run]);
    expect(duel.pawnOf(1).x).toBeGreaterThan(startX + 0.3);
  });

  test("has lost after the third time, and everybody sees it before the ranking", () => {
    const duel = startDuel();
    for (const points of [1, 2, 3]) {
      duel.place(0, { ...beyond, y: 0 });
      duel.pass(1);
      expect(countPoints(duel.details().falls)).toEqual([0, points]);
      expect(duel.rules.isOver).toBe(false);
      if (points < 3) duel.pass(breakSteps);
    }
    duel.pass(finaleSteps - 1);
    expect(duel.rules.isOver).toBe(false);
    duel.pass(1);
    expect(duel.rules.isOver).toBe(true);
    expect(duel.rules.rank()).toEqual([[1], [0]]);
    duel.pass(3 * stepsPerSecond);
    expect(hasFallen(duel.pawnOf(0))).toBe(true);
  });

  test("can still win after two falls", () => {
    const duel = startDuel();
    for (const loser of [0, 0, 1, 1, 1]) {
      duel.place(loser, { ...beyond, y: 0 });
      duel.pass(breakSteps + 1);
    }
    expect(duel.rules.isOver).toBe(true);
    expect(duel.rules.rank()).toEqual([[0], [1]]);
  });

  test("takes nobody along who has just got the point", () => {
    const duel = startDuel();
    duel.place(0, { ...beyond, y: 0 });
    duel.pass(1);
    // The other one leaves the pallet as well, but too late.
    duel.place(1, { x: -4.4, y: 0 });
    duel.pass(20);
    const winner = duel.pawnOf(1);
    expect(countPoints(duel.details().falls)).toEqual([0, 1]);
    expect(winner.y).toBe(0);
    const { center, halfWidth } = duel.rules.pallet.arenaAt(duel.now());
    expect(Math.abs(winner.x - center.x)).toBeLessThanOrEqual(halfWidth);
  });

  test("in the same step as the other one loses if they were further out", () => {
    const fallTogether = (first: number, second: number, seed = 1) => {
      const duel = startDuel(seed);
      duel.place(0, { x: first, y: 0, z: 0 });
      duel.place(1, { x: second, y: 0, z: 0 });
      duel.pass(1);
      return duel.details().falls.map(({ loser }) => loser);
    };
    expect(fallTogether(-4.5, 4.4)).toEqual([0]);
    expect(fallTogether(-4.2, 4.4)).toEqual([1]);
    // Exactly the same, so nobody is always the lucky one.
    const losers = range(12).flatMap((seed) => fallTogether(-4.4, 4.4, seed));
    expect(new Set(losers)).toEqual(new Set([0, 1]));
  });

  test("everybody is told why", () => {
    const shoved = startDuel();
    shoved.place(0, { x: 3, facingX: 1 });
    shoved.place(1, { x: 4 });
    shoved.pass(1, [{ x: 1, shove: true }]);
    shoved.pass(30);
    expect(shoved.details().falls[0]).toMatchObject({
      loser: 1,
      reason: "SHOVED",
    });

    const far = startDuel();
    far.passUntil(() => {
      far.pass(1, [{ x: -1 }]);
      return far.details().falls.length > 0;
    });
    expect(far.details().falls[0]).toMatchObject({ loser: 0, reason: "FAR" });

    const broke = startDuel();
    broke.place(0, { x: -3.9 });
    broke.place(1, { x: 3.9 });
    broke.passUntil(() => broke.details().falls.length > 0);
    expect(broke.details().falls[0]).toMatchObject({ reason: "BROKE" });
  });
});

test("a single shove throws nobody off from the middle, whatever the way", () => {
  for (const [x, z] of [
    [1, 0],
    [0, 1],
    [0, -1],
  ] as const) {
    const duel = startDuel();
    duel.place(0, { x: -x, z: -z });
    duel.place(1, { x: 0.1 * x, z: 0.1 * z });
    duel.pass(1, [{ x, z, shove: true }]);
    duel.pass(40);
    const { x: atX, z: atZ } = duel.pawnOf(1);
    expect(Math.hypot(atX, atZ)).toBeGreaterThan(1.2);
    expect(duel.details().falls).toEqual([]);
  }
});

test("even if the safety net of all games ends it, there is a winner", () => {
  const duel = startDuel();
  expect(duel.rules.rank()).toHaveLength(2);
});

test("the first round is the calmest one", () => {
  const [first, ...others] = palletSumo.breaking;
  let before = first;
  for (const next of others) {
    expect(next.first).toBeLessThan(before.first);
    expect(next.pace).toBeLessThan(before.pace);
    before = next;
  }
  // Even at the very end, a plank shakes for longer than anybody hesitates.
  expect(palletSumo.announcedSteps).toBeGreaterThan(stepsPerSecond);
});

describe("waiting is no way to a draw", () => {
  test("if nobody does anything, somebody still loses", () => {
    const winners = new Set<number | undefined>();
    for (const seed of range(30)) {
      const duel = startDuel(seed);
      duel.passUntil(() => isOver(duel));
      expect(duel.now()).toBeLessThan(55 * stepsPerSecond);
      expect(duel.rules.rank()).toHaveLength(2);
      winners.add(duel.rules.rank()[0]?.[0]);
    }
    expect(winners).toEqual(new Set([0, 1]));
  });

  test("if both only want to stay in the middle, a round ends after 16 seconds", () => {
    for (const seed of range(30)) {
      const duel = startDuel(seed);
      while (duel.details().falls.length === 0) {
        const { center } = duel.rules.pallet.arenaAt(duel.now() + 40);
        const goHome = (position: number, offset: number) => {
          const { x, z } = duel.pawnOf(position);
          return {
            x: Math.sign(Math.round((center.x - x) * 4)),
            z: Math.sign(Math.round((center.z + offset - z) * 4)),
          };
        };
        duel.pass(1, [goHome(0, -0.5), goHome(1, 0.5)]);
        expect(duel.now()).toBeLessThan(18 * stepsPerSecond);
      }
    }
  });
});

test("nothing breaks anymore once it is decided", () => {
  const duel = startDuel(4);
  duel.passUntil(() => isOver(duel));
  const { breaks } = duel.details();
  expect(breaks.length).toBeGreaterThan(0);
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
    // Only the server decides who falls first if both do.
    if (duel.details().falls.at(-1)?.step !== duel.now()) {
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
