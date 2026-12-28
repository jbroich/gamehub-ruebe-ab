import { describe, expect, test } from "vitest";
import {
  createPeelerMove,
  createPeelerRules,
  findImpact,
  findRoller,
  findWorth,
  peeler,
  type PeelerRound,
  type RollerMove,
  stepsOutside,
  sumGains,
} from "../src/shared/minigames/peeler.ts";
import { idle, type Input, type Pawn } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { badConnection, type Conditions, World } from "./network.ts";

const range = (count: number) =>
  Array.from({ length: count }, (_, index) => index);

type Steer = (position: number, step: number) => Partial<Input>;
const stay: Steer = () => idle;
const pull: Partial<Input> = { jump: true };

function startMachine({ seed = 1, figureCount = 3 } = {}) {
  const rules = createPeelerRules({
    figureCount,
    random: createRandom(seed * 104_729),
  });
  let pawns = rules.pawns;
  let step = 0;
  const machine = {
    rules,
    now: () => step,
    pawns: () => pawns,
    details: () => rules.details,
    round: () => rules.details.rounds.at(-1) as PeelerRound,
    pass(count = 1, steer: Steer = stay) {
      for (; count > 0; count--) {
        step++;
        const inputs = pawns.map((_, position) => ({
          ...idle,
          ...steer(position, step),
        }));
        pawns = rules.step(pawns, inputs, step);
      }
    },
    /** Until the results of this round are there. */
    passRound(steer: Steer = stay) {
      const { length } = rules.details.results;
      while (rules.details.results.length === length) machine.pass(1, steer);
      return rules.details.results[length];
    },
    passUntilNext() {
      const { length } = rules.details.rounds;
      while (rules.details.rounds.length === length) machine.pass();
    },
  };
  return machine;
}

describe("the roller", () => {
  test("never says how long it will go on, or whether it means it", () => {
    const rushes = { feints: 0, strikes: 0 };
    for (const seed of range(12)) {
      const machine = startMachine({ seed });
      let latest: RollerMove | undefined;
      while (!machine.rules.isOver) {
        machine.pass();
        const { moves } = machine.details();
        for (const move of moves) {
          // Whatever is in here gets to every page. There must not be more.
          const { isAlarm, ...others } = move;
          expect(Object.keys(others)).toEqual(["step", "height", "speed"]);
          if (isAlarm) expect(move.speed).toBe(0);
          expect(move.step).toBeLessThanOrEqual(machine.now());
        }
        const move = moves.at(-1);
        if (!move || move === latest) continue;
        if (latest?.speed === -peeler.strikeSpeed && move.speed >= 0) {
          rushes.feints++;
        }
        // Both begin in exactly the same way: it stops and rattles.
        if (move.speed < -0.02) {
          expect(move.speed).toBe(-peeler.strikeSpeed);
          expect(latest?.isAlarm).toBe(true);
          expect(move.step - (latest?.step ?? 0)).toBe(peeler.alarm);
        }
        latest = move;
      }
      rushes.strikes += machine.details().results.length;
    }
    expect(rushes.strikes).toBe(12 * peeler.roundCount);
    expect(rushes.feints).toBeGreaterThan(rushes.strikes * 0.6);
    expect(rushes.feints).toBeLessThan(rushes.strikes * 2.5);
  });

  test("strikes at uneven times, early or late", () => {
    const lengths = new Set<number>();
    for (const seed of range(20)) {
      const machine = startMachine({ seed });
      const { from } = machine.round();
      machine.passRound();
      const impact = findImpact(machine.details().moves, machine.now());
      const length = impact - from - peeler.loading;
      lengths.add(Math.round(length / 15));
      // Nobody has to react in the very moment in which it starts.
      expect(length).toBeGreaterThan(peeler.hold.least);
      expect(length).toBeLessThan(
        peeler.longest + peeler.alarm + 1 / peeler.strikeSpeed + 30,
      );
    }
    expect(lengths.size).toBeGreaterThan(5);
  });
});

describe("a round", () => {
  test("pays more for every moment, and double for the last one", () => {
    const machine = startMachine({ seed: 5 });
    const { from } = machine.round();
    const exits = [from + 45, from + 60, from + 70];
    const result = machine.passRound((position, step) =>
      step === exits[position] ? pull : {},
    );
    const worths = exits.map((exit) => findWorth({ from }, exit));
    expect(result?.peeled).toEqual([]);
    expect(result?.bravest).toEqual([2]);
    expect(result?.gains).toEqual([worths[0], worths[1], 2 * (worths[2] ?? 0)]);
    expect(worths[2]).toBeGreaterThan(worths[0] ?? 0);
  });

  test("gives nothing to whoever is still in there", () => {
    const machine = startMachine({ seed: 5 });
    const { from } = machine.round();
    const result = machine.passRound((position, step) =>
      position === 1 && step === from + 50 ? pull : {},
    );
    expect(result?.peeled).toEqual([0, 2]);
    expect(result?.gains[0]).toBe(0);
    expect(result?.bravest).toEqual([1]);
    expect(stepsOutside(machine.pawns()[0] as Pawn)).toBe(0);
    expect(stepsOutside(machine.pawns()[1] as Pawn)).toBeGreaterThan(0);
  });

  test("does not let anybody put the hand back in", () => {
    const machine = startMachine({ seed: 5 });
    machine.pass(50);
    machine.pass(1, () => pull);
    machine.pass(5);
    const [before] = machine.pawns() as [Pawn];
    machine.pass(5, () => pull);
    const [after] = machine.pawns() as [Pawn];
    expect(stepsOutside(after)).toBe(stepsOutside(before) + 5);
  });

  test("does not begin before all hands are in", () => {
    const machine = startMachine({ seed: 5 });
    machine.pass(20, () => pull);
    for (const pawn of machine.pawns()) expect(stepsOutside(pawn)).toBe(0);
    // Whoever still holds the key once it starts has pulled.
    machine.passRound();
    machine.passUntilNext();
    machine.pass();
    for (const pawn of machine.pawns()) expect(stepsOutside(pawn)).toBe(0);
  });

  test("is over soon once nobody is left to be hit", () => {
    const machine = startMachine({ seed: 5 });
    const { from } = machine.round();
    machine.passRound((_, step) => (step === from + 40 ? pull : {}));
    expect(machine.now()).toBeLessThan(from + 40 + 20);
  });
});

test("the sum of all rounds decides who wins", () => {
  const machine = startMachine({ seed: 2, figureCount: 4 });
  const waits = [0, 6, 12];
  while (!machine.rules.isOver) {
    const { from } = machine.round();
    machine.pass(1, (position, step) => {
      const wait = waits[position];
      return wait !== undefined && step === from + 36 + wait ? pull : {};
    });
  }
  const { results, figureCount } = machine.details();
  expect(results).toHaveLength(peeler.roundCount);
  const gains = sumGains(results, figureCount);
  expect(gains[2]).toBeGreaterThan(gains[1] ?? 0);
  expect(gains[1]).toBeGreaterThanOrEqual(gains[0] ?? 0);
  expect(gains[3]).toBe(0);
  expect(machine.rules.rank()[0]).toEqual([2]);
  expect(machine.rules.rank().at(-1)).toContain(3);
});

test.each([2, 3, 4, 5, 6])("%i figures stand at the machine", (count) => {
  const { pawns } = startMachine({ figureCount: count }).rules;
  expect(pawns).toHaveLength(count);
  expect(new Set(pawns.map(({ x }) => x)).size).toBe(count);
});

test("the roller is where its last movement leads", () => {
  const moves: RollerMove[] = [
    { step: 0, height: 1, speed: 0 },
    { step: 10, height: 1, speed: -0.1 },
  ];
  expect(findRoller(moves, 5)).toBe(1);
  expect(findRoller(moves, 15)).toBeCloseTo(0.5);
  expect(findRoller(moves, 40)).toBe(0);
  expect(findImpact(moves, 19)).toBe(Infinity);
  expect(findImpact(moves, 21)).toBeCloseTo(20);
});

describe("with a slow connection", () => {
  // Without messages that get lost: if that happens to the very one with the
  // key, the server rather believes its own measurements, see `Eyesight`.
  const slowConnection: Conditions = { ...badConnection, slowShare: 0 };
  const goodConnection: Conditions = {
    delayMs: 8,
    jitterMs: 3,
    slowShare: 0,
    slowMs: 0,
  };

  /**
   * Two people who pull so long before the roller would arrive on their own
   * screen, or after it. Returns how often each of them was peeled.
   */
  function playOverNetwork(seed: number, beforeMs: number) {
    const rules = createPeelerRules({
      figureCount: 2,
      random: createRandom(seed * 7919),
    });
    const world = new World({
      starts: rules.pawns.map(({ x, z }) => ({ x, z })),
      arena: {
        server: rules.step,
        page: () => createPeelerMove(() => rules.details.rounds),
      },
      conditions: [goodConnection, slowConnection],
      seed,
    });
    const pullsAt = [Infinity, Infinity];
    world.onFrame = (player) => {
      const { others = 0 } = world.pages[player]?.mirror.visibleSteps ?? {};
      const { moves } = rules.details;
      const height = findRoller(moves, others);
      const isRushing =
        findRoller(moves, others) - findRoller(moves, others + 0.5) > 0.02;
      const left = (height / peeler.strikeSpeed) * (1000 / 30);
      // A feint never gets this far down.
      if (height >= peeler.nearest || !isRushing) {
        if (height > 0.5) pullsAt[player] = Infinity;
      } else if (pullsAt[player] === Infinity) {
        pullsAt[player] = world.now + left - beforeMs;
      }
    };
    world.readInput = (player, now) => {
      const pressedAt = pullsAt[player] ?? Infinity;
      const isDown = now >= pressedAt && now < pressedAt + 100;
      return isDown ? { ...idle, jump: true, pressedAt } : idle;
    };
    while (!rules.isOver) world.run(100);
    return [0, 1].map(
      (player) =>
        rules.details.results.filter(({ peeled }) => peeled.includes(player))
          .length,
    );
  }

  const sum = (counts: readonly (readonly number[])[]) =>
    [0, 1].map((player) =>
      counts.reduce((total, one) => total + (one[player] ?? 0), 0),
    );

  test("whoever pulled in time on their own screen is safe", () => {
    const counts = range(10).map((seed) => playOverNetwork(seed + 1, 40));
    expect(sum(counts)).toEqual([0, 0]);
  });

  test("whoever pulled too late is not, however good the connection", () => {
    const rounds = 6 * peeler.roundCount;
    const counts = range(6).map((seed) => playOverNetwork(seed + 1, -60));
    // If messages are late, the roller waits on the screen as well.
    for (const count of sum(counts)) {
      expect(count).toBeGreaterThanOrEqual(rounds - 2);
    }
  });
});
