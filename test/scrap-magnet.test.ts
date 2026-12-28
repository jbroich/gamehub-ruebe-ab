import { describe, expect, test } from "vitest";
import {
  countCubes,
  createReporter,
  findGoal,
} from "../src/client/minigames/scrap-magnet/shown-yard.ts";
import {
  createScrapMagnetRules,
  guessInput,
  scrapMagnet as numbers,
  Scrapyard,
  type ScrapMagnetDetails,
} from "../src/shared/minigames/scrap-magnet.ts";
import { idle, type Input, type Pawn } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

/** What somebody does in the coming step. Everybody else just stands there. */
type Steer = (
  me: Pawn,
  position: number,
  step: number,
) => Partial<Input> | undefined;

function start(figureCount = 4, seed = 1) {
  const rules = createScrapMagnetRules({
    figureCount,
    random: createRandom(seed),
  });
  const { yard } = rules;
  let pawns: Pawn[] = [...rules.pawns];
  let step = 0;
  const put = (position: number, place: Partial<Pawn>) => {
    pawns = pawns.map((pawn, index) =>
      index === position ? { ...pawn, ...place } : pawn,
    );
  };
  return {
    rules,
    yard,
    /** The first one who runs, and the one with the switch. */
    runner: yard.operatorCount,
    switcher: yard.operatorCount - 1,
    play(steps: number, steer: Steer = () => undefined) {
      for (let count = 0; count < steps && !rules.isOver; count++) {
        step++;
        const inputs = pawns.map((pawn, position) => ({
          ...idle,
          ...steer(pawn, position, step),
        }));
        pawns = rules.step(pawns, inputs, step);
      }
    },
    /** Puts somebody somewhere, as if they had run there. */
    put,
    /** The same for the magnet, with everybody on it. */
    putMagnet(x: number, z: number) {
      for (let position = 0; position < yard.operatorCount; position++) {
        put(position, { x: x + yard.offsetOf(position), z });
      }
    },
    /** Lets somebody pick up so many pieces. */
    fill(position: number, count: number) {
      while ((yard.stateAt(step).loads[position]?.length ?? 0) < count) {
        const scrap = yard
          .stateAt(step)
          .scraps.find(({ comesAt }) => comesAt <= step);
        if (!scrap) throw new Error("There is no scrap");
        put(position, { x: scrap.x, z: scrap.z });
        this.play(1);
      }
    },
    get step() {
      return step;
    },
    get pawns() {
      return pawns;
    },
    get state() {
      return yard.stateAt(step);
    },
    get magnet() {
      return yard.findMagnet(pawns);
    },
  };
}

type Game = ReturnType<typeof start>;

const holdSwitch =
  ({ switcher }: Game): Steer =>
  (_, position) =>
    position === switcher ? { jump: true } : undefined;

const runTo = (me: Pawn, x: number, z: number): Partial<Input> => {
  const steer = (missing: number) =>
    Math.abs(missing) < 0.15 ? 0 : Math.sign(missing);
  return { x: steer(x - me.x), z: steer(z - me.z) };
};

/** Everybody next to each other at the back, where nobody pulls at them. */
function clearYard(game: Game): void {
  const { halfWidth, halfDepth } = game.yard.plan;
  game.pawns.forEach((_, position) => {
    if (game.yard.isOperator(position)) return;
    const x = halfWidth - 0.6 - position * 1.05;
    game.put(position, { x, z: halfDepth - 0.5 });
  });
}

/** Where nothing lies in front that somebody could pick up on the way. */
function findClearColumn({ state }: Game): number {
  const column = [-2.8, -2.1, -1.4, -0.7, 0, 0.7, 1.4, 2.1, 2.8].find((x) =>
    state.scraps.every((scrap) => scrap.z < 0 || Math.abs(scrap.x - x) > 1.1),
  );
  if (column === undefined) throw new Error("There is scrap everywhere");
  return column;
}

test.each([
  [4, 1],
  [6, 2],
])("with %i figures, %i ride on the magnet", (figureCount, operatorCount) => {
  const { pawns, yard } = start(figureCount);
  expect(yard.operatorCount).toBe(operatorCount);
  pawns.forEach((pawn, position) => {
    expect(pawn.y > numbers.hoverHeight).toBe(position < operatorCount);
  });
});

test("six of them have about half as much space again as four", () => {
  const [small, large] = [4, 6].map((figureCount) => {
    const { halfWidth, halfDepth } = start(figureCount).yard.plan;
    return halfWidth * halfDepth;
  }) as [number, number];
  expect(large / small).toBeGreaterThan(1.4);
});

describe("the magnet", () => {
  test("with two operators, each of them has one job", () => {
    const game = start(6);
    expect([0, 1].map((position) => game.yard.hasSwitch(position))).toEqual([
      false,
      true,
    ]);
    const { x } = game.magnet;
    // Everybody tries to do what is up to the other one.
    game.play(20, (_, position) =>
      position === 0 ? { jump: true } : { x: 1 },
    );
    expect(game.magnet.x).toBe(x);
    expect(game.magnet.onSteps).toBe(0);
    game.play(20, (_, position) =>
      position === 0 ? { x: 1 } : position === 1 ? { jump: true } : undefined,
    );
    expect(game.magnet.x).toBeGreaterThan(x + 0.8);
    expect(game.magnet.isPulling).toBe(true);
    // Both of them stay on it.
    const [first, second] = game.pawns;
    expect(first?.z).toBe(second?.z);
    expect((second?.x ?? 0) - (first?.x ?? 0)).toBeCloseTo(1.1);
  });

  test("always hangs at the same height, and never reaches a press", () => {
    for (const figureCount of [4, 6]) {
      const game = start(figureCount);
      game.play(150, (_, position) => ({
        x: position === 0 ? 1 : 0,
        jump: game.step % 40 < 25,
      }));
      expect(game.magnet.y).toBeCloseTo(numbers.hoverHeight);
      const reach = game.magnet.x + game.yard.plan.reach;
      expect(reach).toBeLessThanOrEqual(game.yard.pressX + 0.01);
    }
  });

  test("hums first, and only pulls after that", () => {
    const game = start(4);
    game.fill(game.runner, 2);
    clearYard(game);
    game.putMagnet(0, 0);
    game.put(game.runner, { x: 1.5, z: 0 });
    game.play(numbers.warmUp, holdSwitch(game));
    expect(game.magnet.onSteps).toBeGreaterThan(0);
    expect(game.pawns[game.runner]?.x).toBe(1.5);
    game.play(3, holdSwitch(game));
    expect(game.pawns[game.runner]?.x).toBeLessThan(1.45);
  });

  test("drags whoever carries more metal harder, and nobody else", () => {
    const ways = [0, 1, 2, 3].map((count) => {
      const game = start(4);
      game.fill(game.runner, count);
      clearYard(game);
      const x = findClearColumn(game);
      const z = game.yard.plan.reach - 0.8;
      game.putMagnet(x, -0.6);
      game.put(game.runner, { x, z });
      const others = game.pawns.slice(game.runner + 1);
      game.play(numbers.warmUp + 4, holdSwitch(game));
      game.pawns.slice(game.runner + 1).forEach(({ x, z }, index) => {
        expect(x).toBeCloseTo(others[index]?.x ?? 0);
        expect(z).toBeCloseTo(others[index]?.z ?? 0);
      });
      return z - (game.pawns[game.runner]?.z ?? 0);
    });
    expect(ways[0]).toBeCloseTo(0);
    expect(ways).toEqual(ways.toSorted((one, other) => one - other));
    expect(new Set(ways).size).toBe(4);
  });

  test("lets whoever has a single piece get away, but not with three", () => {
    const isCaught = (count: number) => {
      const game = start(4);
      game.fill(game.runner, count);
      clearYard(game);
      const x = findClearColumn(game);
      game.putMagnet(x, -0.6);
      game.put(game.runner, { x, z: 0.7 });
      // As late as somebody who has to see it first.
      game.play(45, (_, position) => {
        if (position === game.switcher) return { jump: true };
        const isAwake = game.step > numbers.warmUp + 3;
        return position === game.runner && isAwake ? { z: 1 } : undefined;
      });
      return game.yard.countCatches(game.step) > 0;
    };
    expect(isCaught(1)).toBe(false);
    expect(isCaught(3)).toBe(true);
  });

  test("holds somebody up there with their metal, and takes them along", () => {
    const game = start(4);
    game.fill(game.runner, 3);
    clearYard(game);
    game.putMagnet(0, 0);
    game.put(game.runner, { x: 0.4, z: 0 });
    game.play(24, holdSwitch(game));
    const pawn = game.pawns[game.runner];
    expect(pawn?.ride).toBeDefined();
    expect(pawn?.y).toBeCloseTo(numbers.hoverHeight);
    // Nobody up there stands on anything.
    expect(pawn?.velocityY).not.toBe(0);
    expect(game.state.loads[game.runner]).toEqual([]);
    expect(game.state.stuck.length).toBeGreaterThanOrEqual(3);
    game.play(15, () => ({ x: 1, jump: true }));
    const { x } = game.magnet;
    expect(x).toBeGreaterThan(1);
    expect(game.pawns[game.runner]?.x).toBeGreaterThan(x - 1.6);
  });

  test("lets everything fall once the current is off", () => {
    const game = start(4);
    const total = game.state.scraps.length;
    game.fill(game.runner, 3);
    clearYard(game);
    game.putMagnet(0, 0);
    game.put(game.runner, { x: 0.4, z: 0 });
    game.play(24, holdSwitch(game));
    game.play(1);
    expect(game.pawns[game.runner]?.ride).toBeUndefined();
    game.play(20);
    expect(game.pawns[game.runner]?.y).toBe(0);
    expect(game.pawns[game.runner]?.staggerSteps).toBeGreaterThan(10);
    // Not a single piece gets lost.
    expect(game.state.stuck).toEqual([]);
    expect(game.state.scraps).toHaveLength(total);
    const { halfDepth } = game.yard.plan;
    for (const { x, z } of game.state.scraps) {
      expect(Math.abs(x)).toBeLessThan(game.yard.pressX - 1);
      expect(Math.abs(z)).toBeLessThan(halfDepth - 0.5);
    }
    game.play(numbers.daze + 2);
    expect(game.pawns[game.runner]?.staggerSteps).toBe(0);
  });

  test("whoever drains the battery has to wait much longer", () => {
    const waitAfter = (heldSteps: number) => {
      const game = start(4);
      clearYard(game);
      game.play(heldSteps, holdSwitch(game));
      game.play(1);
      let waited = 0;
      while (game.magnet.battery < 1 || game.magnet.isDrained) {
        waited++;
        game.play(1);
      }
      return waited;
    };
    const { batterySteps, chargeSteps, drainedChargeSteps } = numbers;
    expect(waitAfter(batterySteps - 5)).toBeLessThan(chargeSteps);
    const drained = waitAfter(batterySteps + 5);
    expect(drained).toBeGreaterThan(drainedChargeSteps - 10);
    const game = start(4);
    game.play(batterySteps + 40, holdSwitch(game));
    expect(game.magnet.onSteps).toBe(0);
  });
});

describe("the scrap", () => {
  test("three pieces make a cube, and less than that makes nothing", () => {
    for (const side of [-1, 1]) {
      const game = start(4);
      const press = { x: side * (game.yard.pressX - 0.3), z: 0 };
      game.fill(game.runner, 2);
      game.put(game.runner, press);
      game.play(2);
      expect(game.state.pressed).toBe(0);
      expect(game.state.loads[game.runner]).toHaveLength(2);
      game.fill(game.runner, 3);
      game.put(game.runner, press);
      game.play(1);
      expect(game.state.pressed).toBe(1);
      expect(game.state.loads[game.runner]).toEqual([]);
      expect(game.yard.countDeliveriesTo(side, game.step)).toBe(1);
      // Just as much comes over the fence again.
      expect(game.state.scraps).toHaveLength(game.yard.plan.scrapCount);
    }
  });

  test("nobody carries more than three pieces", () => {
    const game = start(4);
    game.fill(game.runner, numbers.fullLoad);
    const [scrap] = game.state.scraps;
    game.put(game.runner, { x: scrap?.x ?? 0, z: scrap?.z ?? 0 });
    game.play(5);
    expect(game.state.loads[game.runner]).toHaveLength(numbers.fullLoad);
  });

  test("makes whoever carries it slower", () => {
    const speeds = [0, 1, 2, 3].map((count) => {
      const game = start(4);
      game.fill(game.runner, count);
      clearYard(game);
      const { halfDepth } = game.yard.plan;
      game.put(game.runner, { x: -4.4, z: halfDepth - 0.5, velocityX: 0 });
      game.play(12, (_, position) =>
        position === game.runner ? { x: 1 } : undefined,
      );
      return game.pawns[game.runner]?.velocityX ?? 0;
    });
    expect(speeds.toSorted((one, other) => other - one)).toEqual(speeds);
    expect(new Set(speeds).size).toBe(4);
  });
});

/** The crane hunts, everybody else collects. Always the same. */
function steerAll(game: Game): Steer {
  const { yard, switcher } = game;
  return (me, position, step) => {
    const { scraps, loads } = yard.stateAt(step - 1);
    if (yard.isOperator(position)) {
      const seen = game.pawns;
      // Now and then, the runners get a chance.
      if (step % 260 > 150) return undefined;
      const { x, z, onSteps } = game.magnet;
      const prey = seen.find(
        (pawn, index) =>
          yard.isRunning(pawn, index) && (loads[index]?.length ?? 0) > 0,
      );
      const isHanging = seen.some(
        (pawn, index) => !yard.isOperator(index) && pawn.ride,
      );
      const isClose =
        prey !== undefined && Math.hypot(prey.x - x, prey.z - z) < 1.5;
      const isOn = (isHanging || isClose) && onSteps < 50;
      return {
        ...(prey && position === 0 && runTo({ ...me, x, z }, prey.x, prey.z)),
        jump: position === switcher && isOn,
      };
    }
    if (loads[position]?.length === numbers.fullLoad) {
      const side = me.x < 0 ? -1 : 1;
      return runTo(me, side * (yard.pressX + 1), me.z / 3);
    }
    const goal = scraps[position % scraps.length];
    return goal && runTo(me, goal.x, goal.z);
  };
}

describe("the end", () => {
  test("comes early if nobody disturbs the runners", () => {
    const game = start(4);
    const steer = steerAll(game);
    game.play(numbers.gameSteps, (me, position, step) =>
      position === 0 ? undefined : steer(me, position, step),
    );
    expect(game.step).toBeLessThan(numbers.gameSteps);
    expect(game.state.pressed).toBe(game.yard.plan.target);
    expect(game.rules.rank()).toEqual([[1, 2, 3], [0]]);
  });

  test("comes when the time is up, and then the crane has won", () => {
    const game = start(6);
    game.play(numbers.gameSteps + 5);
    expect(game.step).toBe(numbers.gameSteps);
    expect(game.rules.rank()).toEqual([
      [0, 1],
      [2, 3, 4, 5],
    ]);
  });
});

describe("a page", () => {
  const ahead = 9;
  const parse = (details: string) => JSON.parse(details) as ScrapMagnetDetails;

  function record(figureCount: number) {
    const game = start(figureCount, 5);
    const steer = steerAll(game);
    const messages: { details: string; pawns: Pawn[] }[] = [];
    const inputs: Input[][] = [];
    while (!game.rules.isOver) {
      const now: Input[] = [];
      game.play(1, (me, position, step) => {
        const input = { ...idle, ...steer(me, position, step) };
        now[position] = input;
        return input;
      });
      inputs.push(now);
      const details = JSON.stringify(game.rules.details);
      messages.push({ details, pawns: [...game.pawns] });
    }
    return { game, messages, inputs };
  }

  test.each([4, 6])("knows the same as the server (%i)", (figureCount) => {
    const { game, messages } = record(figureCount);
    const page = new Scrapyard(parse(messages[0]?.details ?? ""));
    page.guessOnlyFor(-1);
    messages.forEach(({ details }, index) => {
      page.learn(parse(details));
      expect(page.stateAt(index + 1)).toEqual(game.yard.stateAt(index + 1));
    });
    expect(game.yard.countCatches(game.step)).toBeGreaterThan(1);
    expect(game.state.pressed).toBeGreaterThan(1);
    // Even at the end, nobody has to send much.
    expect(messages.at(-1)?.details.length).toBeLessThan(10_000);
  });

  test.each([
    ["driver", 0],
    ["one with the switch", 1],
    ["runner", 3],
  ])("shows the own %s where the server will put them", (_, own) => {
    const { messages, inputs } = record(6);
    const page = new Scrapyard(parse(messages[0]?.details ?? ""));
    page.guessOnlyFor(own);
    let surprises = 0;
    for (let index = 0; index + ahead < messages.length; index++) {
      const { details, pawns: known } = messages[index] as (typeof messages)[0];
      page.learn(parse(details));
      let pawns = known;
      for (let next = index + 1; next <= index + ahead; next++) {
        const guessed = pawns.map((pawn, position) =>
          position === own ? (inputs[next]?.[own] ?? idle) : guessInput(pawn),
        );
        pawns = page.move(pawns, guessed, next + 1);
      }
      const truth = messages[index + ahead]?.pawns[own];
      const mine = pawns[own];
      const distance = Math.hypot(
        (mine?.x ?? 0) - (truth?.x ?? 0),
        (mine?.z ?? 0) - (truth?.z ?? 0),
      );
      if (distance > 0.7) surprises++;
    }
    expect(surprises / messages.length).toBeLessThan(0.12);
  });
});

describe("what the page tells", () => {
  const behind = 9;

  test("every piece, every cube and every catch, exactly once", () => {
    const game = start(4, 5);
    const steer = steerAll(game);
    const own = 2;
    const report = createReporter(game.yard, () => own);
    const told = { TAKE: 0, BRING: 0, HIT: 0, LOSE: 0, WARN: 0 };
    let before = { step: 0, seenStep: 0, pawns: game.pawns };
    for (let step = 1; step < 700; step++) {
      game.play(1, steer);
      const seenStep = Math.max(0, step - behind);
      const now = { step, seenStep, pawns: game.pawns };
      const usual = { phase: "PLAYING", startsIn: 0, winners: [] } as const;
      for (const { kind, at } of report(
        { ...usual, ...now },
        { ...usual, ...before },
      )) {
        told[kind]++;
        // Whoever has to run must not be covered by the sign that says so.
        if (kind === "WARN") expect(at?.[1]).toBeGreaterThan(2);
      }
      before = now;
    }
    const { details } = game.rules;
    const isTold = ({ step, position }: { step: number; position: number }) =>
      step <= (position === own ? game.step : game.step - behind);
    expect(told.BRING).toBe(details.deliveries.filter(isTold).length);
    expect(told.HIT).toBe(details.catches.filter(isTold).length);
    // Two pieces at once are told once.
    expect(told.TAKE).toBeGreaterThan(details.pickups.length * 0.8);
    expect(told.TAKE).toBeLessThanOrEqual(details.pickups.length);
    expect(told.WARN).toBeGreaterThan(0);
  });

  test("the own cube counts at once, all others when they are seen", () => {
    const game = start(4);
    game.fill(1, 3);
    game.put(1, { x: game.yard.pressX - 0.3, z: 0 });
    game.play(1);
    const clock = { step: game.step, seenStep: game.step - behind };
    expect(countCubes(game.yard, 1, clock)).toBe(1);
    expect(countCubes(game.yard, 2, clock)).toBe(0);
    const later = { step: game.step + behind, seenStep: game.step };
    expect(countCubes(game.yard, 1, later)).toBe(1);
    expect(countCubes(game.yard, 2, later)).toBe(1);
  });

  test("an arrow leads to the scrap, and then to a press", () => {
    const game = start(4);
    const read = () => ({ step: game.step, pawns: game.pawns });
    game.play(1);
    const first = findGoal(game.yard, 1, read());
    const isScrap = game.state.scraps.some(
      ({ x, z }) => x === first?.[0] && z === first[2],
    );
    expect(isScrap).toBe(true);
    game.fill(1, 3);
    const second = findGoal(game.yard, 1, read());
    expect(Math.abs(second?.[0] ?? 0)).toBe(game.yard.pressX);
    // The crane looks for whoever carries the most.
    const prey = findGoal(game.yard, 0, read());
    expect(prey?.[0]).toBe(game.pawns[1]?.x);
  });
});
