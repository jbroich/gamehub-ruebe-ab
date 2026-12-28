import { describe, expect, test } from "vitest";
import {
  arena,
  createPipeBurstRules,
  createPlumbers,
  directionOf,
  dockOf,
  findSpout,
  isWashed,
  joints,
  moveInCellar,
  type Network,
  pipeBurst,
  type PipeBurstDetails,
  readNetwork,
  readPushed,
} from "../src/shared/minigames/pipe-burst.ts";
import {
  createPawn,
  idle,
  type Input,
  type Pawn,
  stepsPerSecond,
} from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

/** In the middle, the water falls all the time in these tests. */
const details: PipeBurstDetails = { stops: [1, 0] };
const wetStep = 3 * stepsPerSecond;
const dry: Network = { swings: [0, 0, 0], waters: [0, 0, 0], tanks: [0, 0] };
const left: Input = { ...idle, x: -1 };
const right: Input = { ...idle, x: 1 };

/** The first pawn carries the network, wherever it stands. */
function arrange(network: Partial<Network>, ...places: [number, number][]) {
  const { swings, waters, tanks } = { ...dry, ...network };
  return places.map(([x, z], position): Pawn => {
    const gauges = position === 0 ? [...swings, ...waters, ...tanks] : [];
    return { ...createPawn(x, z), ride: { gauges, marks: [4, 0, 0] } };
  });
}

function run(pawns: readonly Pawn[], inputs: Input[], steps: number): Pawn[] {
  let moved = [...pawns];
  for (let count = 0; count < steps; count++) {
    moved = moveInCellar(moved, inputs, wetStep, details);
  }
  return moved;
}

/** Next to the pipe in the middle, which points to the front. */
const beside = (side: number, lever: number): [number, number] => [
  side * 0.85,
  (joints[1]?.z ?? 0) + lever * pipeBurst.pipeLength,
];
const faraway: [number, number] = [-5.5, 2];

describe("pushing pipes", () => {
  test("swings a pipe until it rests in its drain", () => {
    const pawns = run(arrange({}, beside(1, 0.9)), [left], 25);
    const { swings } = readNetwork(pawns);
    expect(swings).toEqual([0, -1, 0]);
    expect(dockOf(-1)).toBe(-1);
    expect(dockOf(0.9)).toBe(0);
    expect(readPushed(pawns[0] as Pawn)).toBe(1);
  });

  test("needs somebody who walks against it", () => {
    const start = arrange({}, beside(1, 0.9));
    for (const input of [idle, right, { ...idle, z: 1 }]) {
      const pawns = run(start, [input], 10);
      expect(readNetwork(pawns).swings).toEqual([0, 0, 0]);
      expect(readPushed(pawns[0] as Pawn)).toBeUndefined();
    }
  });

  test("the longer lever wins, and two win against one", () => {
    const lever = arrange({}, beside(1, 0.9), beside(-1, 0.5));
    expect(readNetwork(run(lever, [left, right], 15)).swings[1]).toBeLessThan(
      -0.3,
    );
    const crowd = arrange({}, beside(1, 0.9), beside(-1, 0.9), beside(-1, 0.5));
    const pushed = run(crowd, [left, right, right], 15);
    expect(readNetwork(pushed).swings[1]).toBeGreaterThan(0.3);
  });

  test("one can hold a resting pipe against another one", () => {
    const { x, z } = directionOf(-1);
    const joint = joints[1] ?? { x: 0, z: 0 };
    const at = (side: number, lever: number): [number, number] => [
      joint.x + lever * pipeBurst.pipeLength * x + side * 0.85 * z,
      joint.z + lever * pipeBurst.pipeLength * z - side * 0.85 * x,
    ];
    const swings = [0, -1, 0];
    const duel = arrange({ swings }, at(1, 0.8), at(-1, 0.9));
    expect(readNetwork(run(duel, [left, right], 30)).swings[1]).toBe(-1);
    const alone = arrange({ swings }, faraway, at(-1, 0.9));
    expect(
      readNetwork(run(alone, [idle, right], 10)).swings[1],
    ).toBeGreaterThan(-0.9);
  });

  test("nobody gets through a pipe, but everybody gets across", () => {
    // Somebody else holds it, so that it cannot give way.
    const start = arrange({}, beside(1, 0.6), beside(-1, 0.6));
    const [walker] = run(start, [left, right], 8);
    expect(walker?.x).toBeGreaterThan(0.6);
    const [jumper] = run(start, [{ ...left, jump: true }, idle], 22);
    expect(jumper?.x).toBeLessThan(-0.6);
  });

  test("a pipe sweeps whoever does not hold against it", () => {
    const start = arrange({}, beside(1, 0.9), beside(-1, 0.9));
    const [, swept] = run(start, [left, idle], 20);
    expect(swept?.x).toBeLessThan(-1.8);
  });
});

describe("the water", () => {
  test("runs through the pipe below the spout, but not at once", () => {
    const steps = pipeBurst.runSeconds * stepsPerSecond;
    const start = arrange({}, faraway);
    const early = readNetwork(run(start, [idle], Math.floor(steps / 2)));
    expect(early.waters[1]).toBeGreaterThan(0);
    expect(early.waters[1]).toBeLessThan(0.5);
    const { waters } = readNetwork(
      run(start, [idle], Math.ceil(2 * steps) + 2),
    );
    expect(waters).toEqual([0, 1, 0]);
  });

  test("fills the tank on the side where the pipe rests", () => {
    for (const side of [-1, 1]) {
      const network = { swings: [0, side, 0], waters: [0, 1, 0] };
      const { tanks } = readNetwork(run(arrange(network, faraway), [idle], 30));
      const [own, other] = side < 0 ? tanks : tanks.toReversed();
      expect(own).toBeCloseTo(pipeBurst.tankInflow, -0.5);
      expect(other).toBe(0);
    }
    // Out of an open end, it only makes a mess.
    const open = { swings: [0, 0.5, 0], waters: [0, 1, 0] };
    const { tanks } = readNetwork(run(arrange(open, faraway), [idle], 10));
    expect(tanks).toEqual([0, 0]);
  });

  test("leaks out of both tanks, and faster out of the fuller one", () => {
    const start = arrange({ tanks: [80, 40] }, faraway);
    const [first, second] = readNetwork(run(start, [idle], 30)).tanks;
    expect(80 - first).toBeCloseTo(2 * (40 - second), 1);
    expect(second).toBeLessThan(38);
  });

  test("washes away whoever stands in front of an open end", () => {
    const front: [number, number] = [0, 1.3];
    const wet = arrange({ waters: [0, 1, 0] }, front);
    expect(isWashed(run(wet, [idle], 1)[0] as Pawn)).toBe(true);
    expect(run(wet, [idle], 15)[0]?.z).toBeGreaterThan(2.3);
    // Nobody walks up against it.
    expect(run(wet, [{ ...idle, z: -1 }], 15)[0]?.z).toBeGreaterThan(1.3);
    const other = { stops: [0, 1] };
    const [dryPawn] = moveInCellar(arrange({}, front), [idle], 60, other);
    expect(isWashed(dryPawn as Pawn)).toBe(false);
  });

  test("helps whoever got the pipe past the middle", () => {
    const network = { swings: [0, 0.2, 0], waters: [0, 1, 0] };
    const pawns = run(arrange(network, faraway), [idle], 60);
    expect(readNetwork(pawns).swings[1]).toBe(1);
  });
});

describe("the spout", () => {
  const { startsAt, staySeconds, travelSeconds } = pipeBurst;
  const at = (seconds: number) => Math.round(seconds * stepsPerSecond);

  test("travels to the next pipe, and pours nothing on the way", () => {
    expect(findSpout(details, 0)).toEqual({
      place: 1,
      pipe: undefined,
      next: 0,
    });
    expect(findSpout(details, at(startsAt + 1)).pipe).toBe(1);
    const between = startsAt + staySeconds + travelSeconds / 2;
    const { place, pipe } = findSpout(details, at(between));
    expect(pipe).toBeUndefined();
    expect(place).toBeCloseTo(0.5, 1);
    const later = startsAt + staySeconds + travelSeconds + 1;
    expect(findSpout(details, at(later))).toEqual({
      place: 0,
      pipe: 0,
      next: undefined,
    });
  });

  test("only tells one stop ahead, and is as often on the left as right", () => {
    for (let seed = 0; seed < 10; seed++) {
      const rules = createPipeBurstRules({
        figureCount: 4,
        random: createRandom(seed),
      });
      expect(rules.details.stops).toHaveLength(2);
      let { pawns } = rules;
      const known: number[] = [];
      const inputs = pawns.map(() => idle);
      for (let step = 1; !rules.isOver; step++) {
        pawns = [...rules.step(pawns, inputs, step)];
        known.push(rules.details.stops.length);
        expect(findSpout(rules.details, step).place).not.toBeNaN();
      }
      const { stops } = rules.details;
      expect(known.at(-1)).toBe(pipeBurst.stopCount);
      expect([stops[0], stops.at(-1)]).toEqual([1, 1]);
      const count = (pipe: number) =>
        stops.filter((stop) => stop === pipe).length;
      expect(count(0)).toBe(count(2));
      // The last pipe still gets its whole share of the water.
      const turn = staySeconds + travelSeconds;
      const lastBegins = startsAt + (stops.length - 1) * turn;
      expect(pipeBurst.seconds - lastBegins).toBeGreaterThan(3);
    }
  });
});

describe("a round", () => {
  /** Everybody presses the same keys all the time. */
  function play(inputs: readonly Input[]) {
    const rules = createPipeBurstRules({
      figureCount: inputs.length,
      random: createRandom(5),
    });
    let { pawns } = rules;
    let step = 0;
    while (!rules.isOver) pawns = rules.step(pawns, inputs, ++step);
    return { rules, pawns, step };
  }

  test("ends in time, and nothing changes afterwards", () => {
    const { rules, pawns, step } = play([idle, idle, idle, idle]);
    expect(step).toBe(pipeBurst.seconds * stepsPerSecond);
    // Nobody touched anything, so nobody has any water.
    expect(rules.rank()).toEqual([[0, 1, 2, 3]]);
    const push = pawns.map(() => ({ ...left, jump: true }));
    let later = pawns;
    for (let count = 1; count < 60; count++) {
      later = rules.step(later, push, step + count);
    }
    const [before, after] = [pawns, later].map(readNetwork);
    expect(after?.tanks).toEqual(before?.tanks);
    expect(after?.swings).toEqual(before?.swings);
  });

  test("the fuller tank wins for the whole team", () => {
    const jumpLeft = { ...left, jump: true };
    const { rules, pawns } = play([idle, idle, idle, jumpLeft, jumpLeft, idle]);
    const { tanks } = readNetwork(pawns);
    const [winners] = rules.rank();
    expect(winners).toEqual(tanks[0] > tanks[1] ? [0, 1, 2] : [3, 4, 5]);
    expect(rules.rank()).toHaveLength(2);
  });

  test("is the same for both sides", () => {
    // Until they meet in the middle, where one has to give way first.
    const inputs = [right, right, left, left];
    let pawns = createPlumbers(4);
    for (let step = 1; step < 80; step++) {
      pawns = moveInCellar(pawns, inputs, step, { stops: [1] });
    }
    const [first, second, third, fourth] = pawns;
    expect(first?.x).toBeCloseTo(-(third?.x ?? 0), 1);
    expect(second?.x).toBeCloseTo(-(fourth?.x ?? 0), 1);
    for (const { x, z } of pawns) {
      expect(Math.abs(x)).toBeLessThanOrEqual(arena.halfWidth - 0.5);
      expect(Math.abs(z - arena.center.z)).toBeLessThanOrEqual(
        arena.halfDepth - 0.5,
      );
    }
  });
});
