import { describe, expect, test } from "vitest";
import {
  listLoot,
  showMagnet,
} from "../src/client/minigames/scrap-magnet/shown-magnet.ts";
import {
  createScrapMagnetRules,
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

const { fall, hold, lift, flight, daze } = numbers;

function start(figureCount = 4, seed = 1) {
  const rules = createScrapMagnetRules({
    figureCount,
    random: createRandom(seed),
  });
  const { yard } = rules;
  let pawns: Pawn[] = [...rules.pawns];
  let step = 0;
  return {
    rules,
    yard,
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
    put(position: number, place: Partial<Pawn>) {
      pawns = pawns.map((pawn, index) =>
        index === position ? { ...pawn, ...place } : pawn,
      );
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
  };
}

/** Somebody who carries one piece and stands right below the magnet. */
function startBelow(figureCount = 4) {
  const game = start(figureCount);
  const runner = game.yard.operatorCount;
  const [scrap] = game.state.scraps;
  if (!scrap) throw new Error("There is no scrap");
  game.put(runner, { x: scrap.x, z: scrap.z });
  game.play(1);
  expect(game.state.loads[runner]).toHaveLength(1);
  const { pawns, yard } = game;
  for (const position of Array.from(
    { length: yard.operatorCount },
    (_, index) => index,
  )) {
    const { y } = pawns[position] as Pawn;
    game.put(position, {
      x: scrap.x + yard.offsetOf(position),
      z: scrap.z,
      y,
    });
  }
  return { game, runner, scrap };
}

const press: Steer = (_, position) =>
  position === 0 ? { jump: true } : undefined;

/** Straight to a place, on eight directions. */
function runTo(me: Pawn, x: number, z: number): Partial<Input> {
  const steer = (missing: number) =>
    Math.abs(missing) < 0.15 ? 0 : Math.sign(missing);
  return { x: steer(x - me.x), z: steer(z - me.z) };
}

test.each([
  [4, 1],
  [6, 2],
])("with %i figures, %i ride on the magnet", (figureCount, operatorCount) => {
  const { pawns, yard } = start(figureCount);
  expect(yard.operatorCount).toBe(operatorCount);
  pawns.forEach((pawn, position) => {
    const isAbove = pawn.y > numbers.hoverHeight;
    expect(isAbove).toBe(position < operatorCount);
  });
});

describe("the crane", () => {
  test("goes everywhere if somebody has it for themselves", () => {
    const game = start(4);
    game.play(90, (_, position) =>
      position === 0 ? { x: 1, z: -1 } : undefined,
    );
    const { x, z } = game.yard.findMagnet(game.pawns);
    expect(x).toBeCloseTo(numbers.crane.halfWidth);
    expect(z).toBeCloseTo(-numbers.crane.halfDepth);
  });

  test("needs both of them if there are two", () => {
    const game = start(6);
    const before = game.yard.findMagnet(game.pawns);
    // The first one may press whatever they like, that is not their job.
    game.play(20, (_, position) => (position === 0 ? { z: 1 } : undefined));
    expect(game.yard.findMagnet(game.pawns)).toEqual(before);
    game.play(20, (_, position) =>
      position === 0 ? { x: -1 } : position === 1 ? { z: 1 } : undefined,
    );
    const after = game.yard.findMagnet(game.pawns);
    expect(after.x).toBeLessThan(before.x - 1);
    expect(after.z).toBeGreaterThan(before.z + 1);
    // Both of them stay on it.
    const [first, second] = game.pawns;
    expect(first?.z).toBe(second?.z);
    expect((second?.x ?? 0) - (first?.x ?? 0)).toBeCloseTo(1.1);
  });

  test("does not reach whoever is at the press", () => {
    const { crane, magnetRadii, pressX } = numbers;
    const reach = crane.halfWidth + Math.max(...magnetRadii);
    expect(reach).toBeLessThan(pressX);
  });

  test("either of them can let it fall, but only one at a time", () => {
    for (const pressers of [[0], [1], [0, 1]]) {
      const game = start(6);
      game.play(3, (_, position) =>
        pressers.includes(position) ? { jump: true } : undefined,
      );
      expect(game.rules.details.drops).toHaveLength(1);
      expect(game.rules.details.drops[0]?.position).toBe(pressers[0]);
    }
  });

  test("comes down where the key was pressed, and needs a while", () => {
    const game = start(4);
    const isPressed: Steer = (_, position) =>
      position === 0 ? { x: 1, jump: true } : undefined;
    game.play(10, (_, position) => (position === 0 ? { x: 1 } : undefined));
    game.play(1, isPressed);
    const { x } = game.yard.findMagnet(game.pawns);
    game.play(fall, isPressed);
    const down = game.yard.findMagnet(game.pawns);
    expect(down.x).toBe(x);
    expect(down.y).toBeCloseTo(numbers.lowestHeight);
    game.play(game.yard.reload - fall - 1, isPressed);
    expect(game.rules.details.drops).toHaveLength(1);
    game.play(2, isPressed);
    expect(game.rules.details.drops).toHaveLength(2);
  });

  test("only drives on once whoever hangs on it is up there", () => {
    const game = start(4);
    game.play(1, press);
    const { x } = game.yard.findMagnet(game.pawns);
    const drive: Steer = (_, position) =>
      position === 0 ? { x: 1 } : undefined;
    game.play(fall + hold + lift - 1, drive);
    expect(game.yard.findMagnet(game.pawns).x).toBe(x);
    game.play(4, drive);
    expect(game.yard.findMagnet(game.pawns).x).toBeGreaterThan(x);
  });

  test.each([4, 6])("is back up before it falls again (%i)", (figureCount) => {
    const { yard } = start(figureCount);
    expect(yard.reload).toBeGreaterThanOrEqual(fall + hold + lift);
  });
});

describe("the magnet", () => {
  test.each([4, 6])("takes whoever carries metal (%i)", (figureCount) => {
    const { game, runner } = startBelow(figureCount);
    game.play(1, press);
    game.play(fall - 1);
    expect(game.pawns[runner]?.staggerSteps).toBe(0);
    game.play(1);
    expect(game.pawns[runner]?.staggerSteps).toBeGreaterThan(0);
    expect(game.state.loads[runner]).toEqual([]);
    expect(game.yard.countCatches(game.step)).toBe(1);
    game.play(hold + lift);
    expect(game.pawns[runner]?.y).toBeGreaterThan(1);
    // Back to where everybody came from, and on they go.
    game.play(flight + daze);
    const pawn = game.pawns[runner];
    expect(Math.abs(pawn?.x ?? 0)).toBeCloseTo(numbers.startX, 0);
    expect(pawn?.y).toBe(0);
    expect(pawn?.staggerSteps).toBe(0);
  });

  test("does nothing to empty hands", () => {
    const game = start(4);
    const { x, z } = game.yard.findMagnet(game.pawns);
    game.put(1, { x, z });
    // Nobody can stand there without taking what lies there.
    const isFree = game.state.scraps.every(
      (scrap) => Math.hypot(scrap.x - x, scrap.z - z) > numbers.grabDistance,
    );
    expect(isFree).toBe(true);
    game.play(1, press);
    game.play(fall + 2);
    expect(game.yard.countCatches(game.step)).toBe(0);
    expect(game.pawns[1]?.staggerSteps).toBe(0);
  });

  test("misses whoever gets out from below it in time", () => {
    const { game, runner, scrap } = startBelow();
    // Right in the middle, there would not be enough time.
    game.put(runner, { x: scrap.x - 0.5 });
    game.play(1, press);
    game.play(fall + 1, (_, position) =>
      position === runner ? { x: -1 } : undefined,
    );
    expect(game.yard.countCatches(game.step)).toBe(0);
    expect(game.state.loads[runner]?.length).toBeGreaterThan(0);
  });

  test("takes the scrap on the ground as well", () => {
    const game = start(4);
    const [scrap] = game.state.scraps;
    if (!scrap) throw new Error("There is no scrap");
    game.put(0, { x: scrap.x, z: scrap.z });
    game.play(1, press);
    game.play(fall);
    const { scraps } = game.state;
    expect(scraps.some(({ id }) => id === scrap.id)).toBe(false);
    // Somebody throws a new piece over the fence.
    expect(scraps).toHaveLength(numbers.scrapCount);
    const comesAt = Math.max(...scraps.map((one) => one.comesAt));
    expect(comesAt).toBe(game.step + numbers.refill);
  });
});

describe("the scrap", () => {
  test("makes whoever carries it slower, up to three pieces", () => {
    const speeds = [0, 1, 2, 3].map((count) => {
      const game = start(4);
      for (let piece = 0; piece < count; piece++) {
        const scrap = game.state.scraps.find(
          ({ comesAt }) => comesAt <= game.step,
        );
        if (!scrap) throw new Error("There is no scrap");
        game.put(1, { x: scrap.x, z: scrap.z });
        game.play(1);
      }
      expect(game.state.loads[1]).toHaveLength(count);
      // Nobody else is in the way.
      game.put(2, { x: -6, z: -2.6 });
      game.put(3, { x: -6, z: -1.4 });
      game.put(1, { x: -2.8, z: 2.6, velocityX: 0, velocityZ: 0 });
      game.play(10, (_, position) => (position === 1 ? { x: -1 } : undefined));
      return Math.abs(game.pawns[1]?.velocityX ?? 0);
    });
    expect(speeds.toSorted((one, other) => other - one)).toEqual(speeds);
    expect(new Set(speeds).size).toBe(4);
  });

  test("is worth more if somebody dares to carry more", () => {
    for (const [count, points] of [
      [1, 3],
      [2, 10],
      [3, 20],
    ] as const) {
      const game = start(4);
      for (let piece = 0; piece < count; piece++) {
        const scrap = game.state.scraps.find(
          ({ comesAt }) => comesAt <= game.step,
        );
        if (!scrap) throw new Error("There is no scrap");
        game.put(1, { x: scrap.x, z: scrap.z });
        game.play(1);
      }
      game.put(1, { x: 0.2 - numbers.pressX, z: 0 });
      game.play(1);
      expect(game.state.pressed).toBe(points);
      expect(game.rules.details.deliveries).toMatchObject([{ side: -1 }]);
    }
  });

  test("can go into the press on the right as well", () => {
    const game = start(4);
    const [scrap] = game.state.scraps;
    if (!scrap) throw new Error("There is no scrap");
    game.put(1, { x: scrap.x, z: scrap.z });
    game.play(1);
    game.put(1, { x: numbers.pressX - 0.2, z: 0 });
    game.play(1);
    expect(game.state.pressed).toBe(numbers.worth[1]);
    expect(game.rules.details.deliveries).toMatchObject([{ side: 1 }]);
  });

  test("goes into the press with a single visit", () => {
    const { game, runner } = startBelow();
    game.play(150, (me, position) =>
      position === runner ? runTo(me, -numbers.pressX - 1, 0) : undefined,
    );
    expect(game.state.loads[runner]).toEqual([]);
    expect(game.state.pressed).toBeGreaterThan(0);
    expect(game.rules.details.deliveries).toHaveLength(1);
  });
});

describe("the end", () => {
  const collect =
    (game: ReturnType<typeof start>): Steer =>
    (me, position, step) => {
      if (game.yard.isOperator(position)) return undefined;
      const { scraps, loads } = game.yard.stateAt(step - 1);
      const count = loads[position]?.length ?? 0;
      if (count >= 2) return runTo(me, -numbers.pressX - 1, me.z / 3);
      const [goal] = scraps.toSorted(
        (one, other) =>
          Math.hypot(one.x - me.x, one.z - me.z) -
          Math.hypot(other.x - me.x, other.z - me.z),
      );
      return goal && runTo(me, goal.x, goal.z);
    };

  test("comes early if nobody disturbs the runners", () => {
    const game = start(4);
    game.play(numbers.gameSteps, collect(game));
    expect(game.step).toBeLessThan(numbers.gameSteps);
    expect(game.state.pressed).toBeGreaterThanOrEqual(numbers.target);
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

  /** The crane hunts, everybody else collects. Always the same. */
  function record(figureCount: number) {
    const game = start(figureCount, 5);
    const { yard } = game;
    const messages: { details: string; pawns: Pawn[] }[] = [];
    const inputs: Input[][] = [];
    while (!game.rules.isOver) {
      const now: Input[] = [];
      const seen = game.pawns;
      game.play(1, (me, position, step) => {
        const input = { ...idle, ...decide(me, position, step, seen) };
        now[position] = input;
        return input;
      });
      inputs.push(now);
      const details = JSON.stringify(game.rules.details);
      messages.push({ details, pawns: [...game.pawns] });
    }
    return { game, messages, inputs };

    function decide(
      me: Pawn,
      position: number,
      step: number,
      seen: readonly Pawn[],
    ): Partial<Input> | undefined {
      const { scraps, loads } = yard.stateAt(step - 1);
      if (yard.isOperator(position)) {
        // Now and then, the runners get a chance.
        if (step % 240 > 130) return undefined;
        const prey = seen.findIndex(
          (pawn, index) =>
            (loads[index]?.length ?? 0) > 0 && pawn.staggerSteps === 0,
        );
        const pawn = seen[prey];
        if (!pawn) return undefined;
        const { x, z } = yard.findMagnet(seen);
        const isAbove = Math.hypot(pawn.x - x, pawn.z - z) < 0.8;
        return {
          ...runTo({ ...me, x, z }, pawn.x, pawn.z),
          jump: isAbove,
        };
      }
      const count = loads[position]?.length ?? 0;
      if (count >= 2) return runTo(me, -numbers.pressX - 1, me.z / 3);
      const goal = scraps[position % scraps.length];
      return goal && runTo(me, goal.x, goal.z);
    }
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
    expect(messages.at(-1)?.details.length).toBeLessThan(5000);
  });

  test.each([
    ["operator", 0],
    ["second operator", 1],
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
        const guessed = known.map((_, position) =>
          position === own ? (inputs[next]?.[own] ?? idle) : idle,
        );
        pawns = page.move(pawns, guessed, next + 1);
      }
      const truth = messages[index + ahead]?.pawns[own];
      const mine = pawns[own];
      const distance = Math.hypot(
        (mine?.x ?? 0) - (truth?.x ?? 0),
        (mine?.z ?? 0) - (truth?.z ?? 0),
      );
      // Two on one magnet notice late where the other one drives.
      if (distance > (own < 2 ? 2.4 : 0.6)) surprises++;
    }
    expect(surprises / messages.length).toBeLessThan(0.1);
  });
});

describe("what the page shows", () => {
  const behind = 9;

  test("the magnet lands when the own figure is there", () => {
    const { game, runner } = startBelow();
    game.play(1, press);
    const pressedAt = game.step;
    game.play(fall + behind + 5);
    const show = (step: number, own: number) =>
      showMagnet(
        game.yard,
        { step, seenStep: step - behind, pawns: game.pawns },
        own,
      );
    const lands = pressedAt + fall;
    expect(show(lands, runner).age).toBeCloseTo(fall);
    expect(show(lands, runner).danger).toBeCloseTo(1);
    // Whoever watches sees everything a bit later, and so do they.
    expect(show(lands + behind, -1).age).toBeCloseTo(fall);
    // Whoever has pressed the key sees it at once.
    expect(show(pressedAt + 2, 0).age).toBe(2);
  });

  test("whatever was below it or in somebody's arms hangs on it", () => {
    const { game } = startBelow();
    game.play(1, press);
    game.play(fall + 2);
    const clock = { step: game.step, seenStep: game.step, pawns: game.pawns };
    const magnet = showMagnet(game.yard, clock, -1);
    expect(magnet.y).toBeCloseTo(numbers.lowestHeight);
    expect(listLoot(game.yard, magnet).length).toBeGreaterThan(0);
    expect(listLoot(game.yard, { ...magnet, age: 300 })).toEqual([]);
  });
});
