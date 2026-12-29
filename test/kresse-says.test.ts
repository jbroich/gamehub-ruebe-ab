import { describe, expect, test } from "vitest";
import {
  type Command,
  createKresseMove,
  createKresseSaysRules,
  isMistake,
  kresseSays,
  type KresseSaysDetails,
  type Order,
  orderCount,
  readAction,
} from "../src/shared/minigames/kresse-says.ts";
import { idle, type Input } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { badConnection, World } from "./network.ts";

const keys: Readonly<Record<Command, Input>> = {
  LEFT: { ...idle, x: -1 },
  RIGHT: { ...idle, x: 1 },
  JUMP: { ...idle, z: -1 },
  DUCK: { ...idle, z: 1 },
};
const opposites = {
  LEFT: "RIGHT",
  RIGHT: "LEFT",
  JUMP: "DUCK",
  DUCK: "JUMP",
} as const;

/** What somebody does in an order, `age` steps after its command appeared. */
type Player = (
  order: Order,
  age: number,
  number: number,
  /** Since she has begun. */
  since: number,
) => Input;

const obey =
  (delay: number): Player =>
  ({ hasZack, command }, age) =>
    hasZack && command && age >= delay && age < delay + 3
      ? keys[command]
      : idle;
const stand: Player = () => idle;

function play(players: readonly Player[], seed = 1) {
  const rules = createKresseSaysRules({
    figureCount: players.length,
    random: createRandom(seed),
  });
  let { pawns } = rules;
  let step = 0;
  while (!rules.isOver) {
    step++;
    const { orders } = rules.details;
    const order = orders.at(-1);
    const inputs = players.map((player) =>
      order
        ? player(
            order,
            step - (order.shownAt ?? Infinity),
            orders.length - 1,
            step - order.from,
          )
        : idle,
    );
    pawns = rules.step(pawns, inputs, step);
  }
  return { ...rules.details, rank: rules.rank(), seconds: step / 30, rules };
}

describe("an order", () => {
  test("gives a point to whoever obeys, and two to the first one", () => {
    const { orders, results, rank } = play([obey(6), obey(9), stand]);
    orders.forEach(({ hasZack, command }, number) => {
      const expected =
        hasZack && command
          ? ["FIRST", "RIGHT", "LATE"]
          : ["CALM", "CALM", "CALM"];
      expect(results[number]?.verdicts).toEqual(expected);
    });
    expect(results.at(-1)?.scores).toEqual([
      2 * kresseSays.zackCount,
      kresseSays.zackCount,
      0,
    ]);
    expect(rank).toEqual([[0], [1], [2]]);
  });

  test("punishes every movement without a Zack, and after a bluff", () => {
    const fidget: Player = (_, __, ___, since) =>
      since > 6 && since < 9 ? keys.LEFT : idle;
    const { orders, results } = play([obey(5), fidget]);
    results.forEach(({ verdicts }, number) => {
      const { hasZack, command } = orders[number] as Order;
      // Whoever moves before anything is shown was not told to.
      expect(verdicts[1]).toBe(hasZack && command ? "WRONG" : "FOOLED");
    });
  });

  test("takes a point from whoever does something else, but never more", () => {
    const wrong: Player = ({ command }, age) =>
      command && age >= 5 && age < 8 ? keys[opposites[command]] : idle;
    const { results } = play([obey(6), wrong]);
    expect(results.every(({ scores }) => scores[1] === 0)).toBe(true);
    const mistakes = results.filter(({ verdicts }) => isMistake(verdicts[1]));
    expect(mistakes).toHaveLength(orderCount - kresseSays.bluffCount);
    const clumsyOnce: Player = (...now) =>
      (now[2] === 2 ? wrong : obey(8))(...now);
    const played = play([clumsyOnce, stand], 5);
    const before = played.results[1]?.scores[0] ?? 0;
    const isOrder = played.orders[2]?.hasZack && played.orders[2].command;
    const change = (played.results[2]?.scores[0] ?? 0) - before;
    expect(change).toBe(isOrder || before > 0 ? -1 : 0);
  });

  test("is no longer open once its time is over", () => {
    const { results, orders } = play([
      obey(kresseSays.window.first + 2),
      obey(4),
    ]);
    orders.forEach(({ hasZack, command }, number) => {
      if (hasZack && command) {
        expect(results[number]?.verdicts[0]).toBe("LATE");
      }
    });
  });
});

test("the first one means it, the second one does not, and it stays varied", () => {
  for (let seed = 1; seed <= 40; seed++) {
    const { orders, seconds } = play([stand, stand], seed);
    expect(orders).toHaveLength(orderCount);
    expect(orders[0]).toMatchObject({ hasZack: true });
    expect(orders[1]).toMatchObject({ hasZack: false });
    const bluffs = orders.filter((one) => one.hasZack && !one.command);
    expect(bluffs).toHaveLength(kresseSays.bluffCount);
    expect(orders.slice(0, 5)).not.toContain(bluffs[0]);
    // Even if everybody sleeps, nobody has to watch that for long.
    expect(seconds).toBeLessThan(41);
  }
});

test("she gets faster from the first order to the last one", () => {
  const { orders } = play([stand, stand], 3);
  const lengthOf = ({ from, endsAt = 0 }: Order) => endsAt - from;
  const [first, last] = [orders[0] as Order, orders.at(-1) as Order];
  expect(lengthOf(last)).toBeLessThan(0.7 * lengthOf(first));
});

test("nobody learns anything before it is to be seen", () => {
  for (let seed = 1; seed <= 12; seed++) {
    const rules = createKresseSaysRules({
      figureCount: 2,
      random: createRandom(seed),
    });
    let { pawns } = rules;
    for (let step = 1; !rules.isOver; step++) {
      pawns = rules.step(pawns, [], step);
      const { orders, ...others } = rules.details;
      expect(Object.keys(others)).toEqual(["figureCount", "results"]);
      for (const order of orders) {
        const { from, hasZack, command, shownAt, endsAt, ...rest } = order;
        expect(rest).toEqual({});
        expect(from).toBeLessThanOrEqual(step);
        expect(typeof hasZack).toBe("boolean");
        expect(shownAt ?? 0).toBeLessThanOrEqual(step);
        expect(endsAt ?? 0).toBeLessThanOrEqual(step);
        expect(command === undefined).toBe(shownAt === undefined);
      }
    }
  }
});

describe("whoever moves", () => {
  const move = createKresseMove(2);
  const start = createKresseSaysRules({
    figureCount: 2,
    random: createRandom(1),
  }).pawns;

  test("hops away and is back on the own spot soon, whatever they hold", () => {
    let pawns = [...start];
    const places: number[] = [];
    for (let step = 1; step <= 60; step++) {
      pawns = move(pawns, [keys.LEFT, idle], step);
      places.push((pawns[0]?.x ?? 0) - (start[0]?.x ?? 0));
    }
    expect(Math.min(...places)).toBeLessThan(-0.5);
    // Holding the key is a single press, not one after the other.
    expect(places.slice(16)).toEqual(places.slice(16).map(() => 0));
    expect(pawns[1]).toEqual(start[1]);
  });

  test("does not lose a press that was over within one step", () => {
    const late = { ...idle, missed: [keys.DUCK] };
    const [pawn] = move(start, [late, idle], 1);
    expect(pawn && readAction(pawn)).toEqual({ command: "DUCK", steps: 1 });
    expect(pawn?.isDucking).toBe(true);
  });

  test("jumps with either key", () => {
    for (const input of [keys.JUMP, { ...idle, jump: true }]) {
      const [pawn] = move(start, [input, idle], 1);
      expect(pawn && readAction(pawn)?.command).toBe("JUMP");
      expect(pawn?.velocityY).toBeGreaterThan(0);
    }
  });
});

test("a slow connection costs nobody the first place", () => {
  const wins = [0, 0];
  let mistakes = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const rules = createKresseSaysRules({
      figureCount: 2,
      random: createRandom(seed * 7919),
    });
    const good = { delayMs: 8, jitterMs: 3, slowShare: 0, slowMs: 0 };
    const world = new World({
      starts: rules.pawns.map(({ x, z }) => ({ x, z })),
      arena: { server: rules.step, page: () => createKresseMove(2) },
      conditions: [good, { ...badConnection, slowShare: 0 }],
      seed,
    });
    /** Both react equally fast to what is on their own screen. */
    const reactionMs = [400, 370];
    const seen = [new Map<number, number>(), new Map<number, number>()];
    world.readInput = (player, now) => {
      const { others = 0 } = world.pages[player]?.mirror.visibleSteps ?? {};
      const { orders } = rules.details as KresseSaysDetails;
      const order = orders.findLast(({ from }) => from <= others);
      const { command, hasZack, shownAt = Infinity } = order ?? {};
      if (!command || !hasZack || others < shownAt) return idle;
      const seenAt = seen[player]?.get(shownAt) ?? now;
      seen[player]?.set(shownAt, seenAt);
      const pressedAt = seenAt + (reactionMs[player] ?? 0);
      const isDown = now >= pressedAt && now < pressedAt + 90;
      return isDown ? { ...keys[command], pressedAt } : idle;
    };
    while (!rules.isOver) world.run(100);
    for (const { verdicts } of rules.details.results) {
      verdicts.forEach((verdict, player) => {
        if (verdict === "FIRST") wins[player] = (wins[player] ?? 0) + 1;
        if (isMistake(verdict)) mistakes++;
      });
    }
  }
  expect(mistakes).toBe(0);
  // The one with the slow connection is a bit faster, and that is what counts.
  expect(wins[1]).toBeGreaterThan(0.8 * 6 * kresseSays.zackCount);
});
