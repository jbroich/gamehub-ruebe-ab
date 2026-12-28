import { describe, expect, test } from "vitest";
import { crosscut as crosscutLook } from "../src/client/minigames/crosscut/crosscut.ts";
import {
  createCrosscutPawns,
  createCrosscutRules,
  crosscut,
  findCrew,
  findTop,
  guessInput,
  moveAtSaw,
  readJump,
  readSaw,
  type Saw,
} from "../src/shared/minigames/crosscut.ts";
import { idle, type Input, type Pawn } from "../src/shared/movement.ts";
import { createRandom, type Conditions, World } from "./network.ts";

const range = (count: number) =>
  Array.from({ length: count }, (_, index) => index);

/** By position. Everybody else does nothing. */
type Holding = Readonly<Record<number, boolean>>;

function startShift(figureCount = 4) {
  const rules = createCrosscutRules({ figureCount, random: () => 0 });
  let { pawns } = rules;
  let step = 0;
  const shift = {
    rules,
    pawns: () => pawns,
    now: () => step,
    saw: (team = 0) => readSaw(pawns, findCrew(team, figureCount)),
    pass(steps: number, holding: Holding = {}) {
      for (let count = 0; count < steps; count++) {
        step++;
        const inputs = pawns.map((_, position): Input => ({
          ...idle,
          jump: holding[position] ?? false,
        }));
        pawns = rules.step(pawns, inputs, step);
      }
    },
    /** Pulls until the blade is there, and rests for a while. */
    pull(position: number, rest = 0) {
      const own = position % (figureCount / 2) === 0 ? -1 : 1;
      const team = position < figureCount / 2 ? 0 : 1;
      while (shift.saw(team).blade !== own) shift.pass(1, { [position]: true });
      shift.pass(rest);
    },
  };
  return shift;
}

describe.each([4, 6])("with %i figures", (figureCount) => {
  test("two hold on to every saw, and the third one stands above", () => {
    const pawns = createCrosscutPawns(figureCount);
    // The cards are in the same order.
    const places = pawns.map(({ x }) => x);
    expect(places).toEqual(places.toSorted((one, other) => one - other));
    for (const team of [0, 1]) {
      const { left, right, top } = findCrew(team, figureCount);
      expect(pawns[left]?.facingX).toBe(1);
      expect(pawns[right]?.facingX).toBe(-1);
      expect(top === undefined).toBe(figureCount === 4);
      if (top !== undefined) expect(pawns[top]?.y).toBeCloseTo(findTop(0), 3);
      expect(readSaw(pawns, findCrew(team, figureCount)).depth).toBe(0);
    }
  });

  test("both sides are the same", () => {
    const shift = startShift(figureCount);
    const { left, right } = findCrew(1, figureCount);
    const other = findCrew(0, figureCount);
    for (let count = 0; count < 6; count++) {
      shift.pass(20, { [left]: true, [other.left]: true });
      shift.pass(20, { [right]: true, [other.right]: true });
    }
    expect(shift.saw(0)).toEqual(shift.saw(1));
    expect(shift.saw(0).depth).toBeGreaterThan(0);
  });

  test("the first pumpkin that falls apart ends it", () => {
    const shift = startShift(figureCount);
    const { left, right, top = -1 } = findCrew(1, figureCount);
    while (!shift.rules.isOver) {
      const { blade, pinch } = shift.saw(1);
      const isUp = readJump(shift.pawns()[top] ?? ({} as Pawn)) > 0;
      const jumps = pinch > 0.2 && !isUp && Math.abs(blade) > 0.9;
      const turn = Math.floor(shift.now() / 19) % 2 === 0 ? left : right;
      shift.pass(1, { [turn]: true, [top]: jumps });
      expect(shift.now()).toBeLessThanOrEqual(crosscut.duration);
    }
    const [winners] = shift.rules.rank();
    expect(winners).toEqual(range(figureCount).slice(figureCount / 2));
    expect(shift.rules.rank()).toHaveLength(2);
  });
});

test("nobody wins if nobody saws", () => {
  const shift = startShift();
  shift.pass(crosscut.duration - 1);
  expect(shift.rules.isOver).toBe(false);
  shift.pass(1);
  expect(shift.rules.isOver).toBe(true);
  expect(shift.rules.rank()).toEqual([[0, 1, 2, 3]]);
});

test("needs two for every saw", () => {
  for (const figureCount of [2, 3, 5]) {
    expect(() => createCrosscutRules({ figureCount, random: () => 0 })).toThrow(
      RangeError,
    );
  }
});

describe("the saw", () => {
  test("comes to whoever pulls, and stays there", () => {
    const shift = startShift();
    expect(shift.saw().blade).toBe(1);
    shift.pull(0);
    expect(shift.saw().blade).toBe(-1);
    const { depth } = shift.saw();
    expect(depth).toBeCloseTo(crosscut.cut.pair, 3);
    // Pulling at a saw that is already there does nothing.
    shift.pass(30, { 0: true });
    expect(shift.saw().depth).toBe(depth);
    expect(shift.saw(1).depth).toBe(0);
  });

  test("gets faster if both take over in time, and slower if not", () => {
    const shift = startShift();
    const measure = (rest: number) => {
      for (let count = 0; count < 4; count++) {
        shift.pull(0, rest);
        shift.pull(1, rest);
      }
      return shift.saw().swing;
    };
    const good = measure(0);
    expect(good).toBeGreaterThan(0.7);
    expect(measure(12)).toBe(0);
    expect(measure(3)).toBeGreaterThan(0);
    expect(measure(3)).toBeLessThan(good);
  });

  test("does not reward short pulls", () => {
    const shift = startShift();
    shift.pull(0);
    shift.pull(1);
    const { swing } = shift.saw();
    expect(swing).toBeGreaterThan(0);
    for (let count = 0; count < 4; count++) {
      shift.pass(6, { 0: true });
      shift.pass(6, { 1: true });
    }
    expect(shift.saw().swing).toBe(0);
  });

  test("bends if both pull, and jams if they do not stop", () => {
    const shift = startShift();
    shift.pull(0);
    shift.pass(5, { 1: true });
    shift.pass(3, { 0: true, 1: true });
    const { bend, blade } = shift.saw();
    expect(bend).toBeGreaterThan(0.4);
    expect(shift.saw().jamSteps).toBe(0);
    // Whoever lets go in time saves it.
    shift.pass(4, { 1: true });
    expect(shift.saw().bend).toBeLessThan(bend);
    expect(shift.saw().blade).toBeGreaterThan(blade);
    shift.pass(8, { 0: true, 1: true });
    const jammed = shift.saw();
    expect(jammed.jamSteps).toBeGreaterThan(0);
    expect(jammed.swing).toBe(0);
    shift.pass(jammed.jamSteps - 1, { 1: true });
    expect(shift.saw().blade).toBe(jammed.blade);
    shift.pass(4, { 1: true });
    expect(shift.saw().blade).toBeGreaterThan(jammed.blade);
    expect(shift.saw().bend).toBe(0);
  });
});

describe("the wedge", () => {
  /** Saws for a while, so that the cut closes. */
  function startPinched() {
    const shift = startShift(6);
    for (let count = 0; count < 4; count++) {
      shift.pull(0);
      shift.pull(2);
    }
    return shift;
  }

  test("opens the cut if somebody lands on it while the saw turns", () => {
    const shift = startPinched();
    const { pinch, swing } = shift.saw();
    expect(pinch).toBeGreaterThan(0.5);
    shift.pass(1, { 1: true });
    expect(shift.pawns()[1]?.y).toBeGreaterThan(findTop(shift.saw().depth));
    shift.pass(25);
    expect(shift.saw().pinch).toBeCloseTo(pinch - crosscut.wedge.relief, 3);
    expect(shift.saw().swing).toBe(swing);
    expect(readJump(shift.pawns()[1] as Pawn)).toBe(0);
  });

  test("bends the blade if the saw is in the middle", () => {
    const shift = startPinched();
    const { pinch } = shift.saw();
    // To the middle, and then nobody moves it anymore.
    shift.pass(5, { 0: true });
    shift.pass(12);
    expect(Math.abs(shift.saw().blade)).toBeLessThan(crosscut.wedge.turn);
    const before = shift.saw();
    shift.pass(1, { 1: true });
    shift.pass(16);
    expect(shift.saw().pinch).toBeGreaterThanOrEqual(pinch);
    expect(shift.saw().bend).toBeGreaterThan(crosscut.wedge.dent - 0.15);
    expect(shift.saw().swing).toBeLessThan(before.swing);
  });

  test("a closed cut takes longer", () => {
    const shift = startPinched();
    const cutOnce = () => {
      const { depth } = shift.saw();
      shift.pull(0);
      shift.pull(2);
      return shift.saw().depth - depth;
    };
    const first = cutOnce();
    for (let count = 0; count < 4; count++) cutOnce();
    expect(cutOnce()).toBeLessThan(first * 0.8);
  });
});

describe("what the cards say", () => {
  const { start } = crosscutLook;
  const read = (figureCount: number, marks: readonly number[]) => {
    const pawns = createCrosscutPawns(figureCount);
    const first = pawns[0] as Pawn;
    pawns[0] = { ...first, ride: { gauges: [], marks: [4, 0, ...marks] } };
    const round = start({ figureCount }, figureCount);
    const moment = {
      phase: "PLAYING",
      startsIn: 0,
      step: 100,
      seenStep: 97,
      pawns,
      winners: [],
    } as const;
    return {
      cards: pawns.map((_, position) => round.describePawn(position, moment)),
      meter: round.readMeter(moment),
      news: round.tellNews?.(moment, []),
    };
  };

  test("says whose turn it is, before anybody has pulled", () => {
    const { cards, meter } = read(4, [1, 0, 0, 0, 0, 0, 0, 0, 1, 5, 0]);
    expect(cards).toEqual(["ist dran", "lässt los", "ist dran", "lässt los"]);
    expect(meter).toEqual({ value: "0 %", caption: "Gleichstand" });
  });

  test("says who pulls, and that nothing works anymore", () => {
    const pulling = read(4, [0.2, 0.1, 0.499, 0, 0.9, 0, 1, 0, 1, 0, 0]);
    expect(pulling.cards.slice(0, 2)).toEqual(["lässt los", "zieht"]);
    expect(pulling.meter).toEqual({
      value: "49 %",
      caption: "Team Ritsch führt",
    });
    expect(pulling.news).toBe("Team Ritsch ist im Schwung!");
    const jammed = read(4, [0.2, 0, 0.5, 0, 0, 1, 1, 30, 1, 0, 1]);
    expect(jammed.cards.slice(0, 2)).toEqual(["Säge klemmt", "Säge klemmt"]);
    expect(jammed.news).toBe("Team Ritsch hat die Säge verbogen!");
  });

  test("tells whoever stands on top when to jump", () => {
    const describeTop = (blade: number, pinch: number) =>
      read(6, [blade, 0, 0.5, pinch, 0, 0, 1, 0, 1, 0, 0]).cards[1];
    expect(describeTop(0.95, 0.6)).toBe("jetzt springen");
    expect(describeTop(0.1, 0.6)).toBe("Schnitt klemmt");
    expect(describeTop(0.95, 0.1)).toBe("steht oben");
    // Only those teams that have somebody up there get told about it.
    expect(start({ figureCount: 4 }, 4).teams?.[0]?.keys).toEqual([]);
    expect(start({ figureCount: 6 }, 6).teams?.[0]?.keys).toHaveLength(1);
  });
});

describe("over the network", () => {
  const near: Conditions = {
    delayMs: 8,
    jitterMs: 3,
    slowShare: 0,
    slowMs: 0,
  };
  const far: Conditions = { ...near, delayMs: 40, jitterMs: 10 };

  /**
   * Four people who look at their own screen and need up to so long until they
   * do something about it. The first two share a good connection.
   */
  function playOverNetwork(seed: number, hesitationMs: number): readonly Saw[] {
    const rules = createCrosscutRules({ figureCount: 4, random: () => 0 });
    const world = new World({
      starts: rules.pawns,
      arena: { server: rules.step, page: () => moveAtSaw },
      conditions: [near, near, far, far],
      guessInput,
      seed,
    });
    const random = createRandom(seed * 77);
    const hands = range(4).map(() => ({
      isHolding: false,
      changesAt: Infinity,
    }));
    world.readInput = (player, now) => {
      const crew = findCrew(player < 2 ? 0 : 1, 4);
      const shown = world.shownBy(player);
      const hand = hands[player];
      if (!hand || !shown[crew.left]) return idle;
      const saw = readSaw(shown, crew);
      const way = saw.blade * (player === crew.left ? -1 : 1);
      const isTime = hand.isHolding ? way > 0.97 : way < -0.97;
      if (saw.jamSteps > 0) {
        hand.isHolding = false;
        hand.changesAt = Infinity;
      } else if (isTime && hand.changesAt === Infinity) {
        hand.changesAt = now + hesitationMs * random();
      }
      if (now >= hand.changesAt) {
        hand.isHolding = !hand.isHolding;
        hand.changesAt = Infinity;
      }
      return { ...idle, jump: hand.isHolding };
    };
    while (!rules.isOver) world.run(100);
    return [0, 1].map((team) => readSaw(world.room.pawns, findCrew(team, 4)));
  }

  test.each([0, 80])(
    "a team far away saws as fast, if it hesitates up to %i ms",
    (hesitationMs) => {
      const depths = range(8).map((seed) =>
        playOverNetwork(seed + 1, hesitationMs).map(({ depth }) => depth),
      );
      const [nearby = 0, faraway = 0] = [0, 1].map(
        (team) => depths.reduce((sum, both) => sum + (both[team] ?? 0), 0) / 8,
      );
      expect(nearby).toBeGreaterThan(0.9);
      expect(faraway).toBeGreaterThan(nearby * 0.93);
    },
  );
});
