import { describe, expect, test } from "vitest";
import {
  countWater,
  createPipeBurstRules,
  createPlumbers,
  findCellar,
  findTurn,
  loadOf,
  moveInCellar,
  pipeBurst,
  type PipeBurstDetails,
  placeAtPipe,
  readStruggle,
  readSwing,
  sideOf,
} from "../src/shared/minigames/pipe-burst.ts";
import {
  bodyRadius,
  createPawn,
  idle,
  type Input,
  type Pawn,
  stepsPerSecond,
} from "../src/shared/movement.ts";

const fresh: PipeBurstDetails = { landings: [] };
const left: Input = { ...idle, x: -1 };
const right: Input = { ...idle, x: 1 };
const small = findCellar(4);
const large = findCellar(6);

/** Four of them, and by default nobody is anywhere near the pipe. */
function arrange(
  places: Record<number, { x: number; z: number }>,
  swing = 0,
): Pawn[] {
  return createPlumbers(4).map((pawn, position): Pawn => {
    const side = sideOf(position, 4);
    const corner = { x: -side * 5.4, z: position % 2 ? 2.9 : 1.6 };
    const { x, z } = places[position] ?? corner;
    const gauges = position === 0 ? [swing, 0] : [];
    const marks = pawn.ride?.marks ?? [];
    return { ...createPawn(x, z), ride: { gauges, marks } };
  });
}

/** Next to the pipe, on the side of a team. */
const at = (position: number, lever: number, distance = 0, swing = 0) =>
  placeAtPipe(swing, lever, sideOf(position, 4), small, distance);

function run(
  start: readonly Pawn[],
  inputs: Record<number, Input>,
  steps: number,
  details = fresh,
  firstStep = 1,
): Pawn[] {
  let pawns = [...start];
  for (let count = 0; count < steps; count++) {
    const all = pawns.map((_, position) => inputs[position] ?? idle);
    pawns = moveInCellar(pawns, all, firstStep + count, details);
  }
  return pawns;
}

/** Plays until it is over, and everybody does the same all the time. */
function play(figureCount: number, inputs: readonly Input[]) {
  const rules = createPipeBurstRules({ figureCount, random: () => 0.7 });
  let { pawns } = rules;
  let step = 0;
  while (!rules.isOver && step < 1800) {
    pawns = rules.step(pawns, inputs, ++step);
  }
  return { rules, pawns, step };
}

describe("pushing the pipe", () => {
  test("moves it to the other side, where the own tank is", () => {
    const start = arrange({ 0: at(0, 0.9), 2: at(2, 0.9) });
    expect(readSwing(run(start, { 0: right }, 30))).toBeGreaterThan(0.05);
    expect(readSwing(run(start, { 2: left }, 30))).toBeLessThan(-0.05);
    expect(readSwing(run(start, { 0: right, 2: left }, 30))).toBe(0);
    expect(readSwing(run(start, { 0: left, 2: idle }, 5))).toBe(0);
  });

  test("works better at the far end, and better for two", () => {
    const push = (places: Parameters<typeof arrange>[0]) =>
      readSwing(run(arrange(places), { 0: right, 1: right }, 20));
    const near = push({ 0: at(0, 0.3) });
    const far = push({ 0: at(0, 0.9) });
    const both = push({ 0: at(0, 0.9), 1: at(1, 0.5) });
    expect(near).toBeGreaterThan(0);
    expect(far).toBeGreaterThan(near * 1.3);
    expect(both).toBeGreaterThan(far * 1.3);
  });

  test("nobody slides along it, however it leans", () => {
    const start = arrange({ 0: at(0, 0.85, 0, -0.5) }, -0.5);
    const [pawn] = run(start, { 0: right }, 25);
    const { x, z } = pawn as Pawn;
    const distance = Math.hypot(x - small.joint.x, z - small.joint.z);
    const { x: x0, z: z0 } = at(0, 0.85, 0, -0.5);
    const before = Math.hypot(x0 - small.joint.x, z0 - small.joint.z);
    expect(distance).toBeCloseTo(before, 0.5);
  });

  test("a run-up is worth more than pushing, the longer the better", () => {
    const ram = (distance: number) => {
      const start = arrange({ 0: at(0, 0.9, distance) });
      let pawns = start;
      for (let step = 1; step < 60; step++) {
        pawns = run(pawns, { 0: right }, 1, fresh, step);
        const { ramSteps, ramStrength } = readStruggle(pawns[0] as Pawn);
        if (ramSteps > 0) return { ramStrength, pawns: run(pawns, {}, 6) };
      }
      return { ramStrength: 0, pawns };
    };
    const [short, long] = [ram(1.6), ram(3)];
    expect(ram(0.3).ramStrength).toBe(0);
    expect(short.ramStrength).toBeGreaterThan(0.4);
    expect(long.ramStrength).toBe(1);
    expect(readSwing(long.pawns)).toBeGreaterThan(readSwing(short.pawns));
    const pushed = run(arrange({ 0: at(0, 0.9) }), { 0: right }, 7);
    expect(readSwing(long.pawns)).toBeGreaterThan(2 * readSwing(pushed));
  });

  test("a ram throws back whoever leans against the other side", () => {
    const start = arrange({
      0: at(0, 0.9, 3),
      2: at(2, 0.7),
      3: at(3, 0.3, 2),
    });
    const pawns = run(start, { 0: right, 2: left }, 24);
    const thrown = pawns[2] as Pawn;
    expect(readStruggle(thrown).knockSteps).toBeGreaterThan(0);
    expect(thrown.x).toBeGreaterThan(at(2, 0.7).x + 0.5);
    // Whoever does not touch it feels nothing.
    expect(readStruggle(pawns[3] as Pawn).knockSteps).toBe(0);
  });

  test("two who ram it at the same time only make a noise", () => {
    const start = arrange({ 0: at(0, 0.9, 3), 2: at(2, 0.9, 3) });
    const pawns = run(start, { 0: right, 2: left }, 30);
    expect(readSwing(pawns)).toBe(0);
    for (const position of [0, 2]) {
      const struggle = readStruggle(pawns[position] as Pawn);
      expect(struggle.ramStrength).toBe(1);
      expect(struggle.knockSteps).toBe(0);
    }
  });

  test("the longer nobody wins, the more it wants to one side", () => {
    const start = arrange({}, 0.2);
    const early = readSwing(run(start, {}, 20));
    const late = readSwing(run(start, {}, 20, fresh, 300));
    expect(early).toBeGreaterThan(0.2);
    expect(late).toBeGreaterThan(early);
  });
});

describe("nobody gets across", () => {
  test("neither through the pipe nor over it", () => {
    for (const jump of [false, true]) {
      const start = arrange({ 0: at(0, 0.5, 2) }, 0);
      // Somebody holds it from the other side.
      const holding = arrange({
        0: at(0, 0.5, 2),
        2: at(2, 0.9),
        3: at(3, 0.5),
      });
      for (const pawns of [start, holding]) {
        let now = pawns;
        for (let step = 1; step < 40; step++) {
          now = run(now, { 0: { ...right, jump }, 2: left, 3: left }, 1);
          const { x = 0, z = 0 } = now[0] ?? {};
          const { x: edgeX, z: edgeZ } = at(0, 0.5, -0.08, readSwing(now));
          const { x: aX, z: aZ } = at(0, 0.5, 1, readSwing(now));
          const inside =
            (x - edgeX) * (aX - edgeX) + (z - edgeZ) * (aZ - edgeZ);
          expect(inside).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });

  test("the water in front of it throws everybody back", () => {
    for (const z of [-2.2, -2.7]) {
      let pawns = arrange({ 0: { x: -2.5, z } });
      let wasWet = false;
      for (let step = 1; step < 200; step++) {
        pawns = run(pawns, { 0: { ...right, jump: step % 40 < 9 } }, 1);
        const pawn = pawns[0] as Pawn;
        // As if somebody held it from the other side.
        const marks = pawn.ride?.marks ?? [];
        pawns[0] = { ...pawn, ride: { gauges: [0, 0], marks } };
        wasWet ||= readStruggle(pawn).washSteps > 0;
        expect(pawn.x).toBeLessThan(-0.2);
      }
      // Closer to the pipe, its end is already in the way.
      expect(wasWet).toBe(z < -2.5);
    }
  });

  test.each([small, large])("nor around the joint", ({ arena, joint }) => {
    const [, , pump] = arena.obstacles ?? [];
    expect(pump?.x).toBe(joint.x);
    const front = arena.center.z + arena.halfDepth;
    expect((pump?.z ?? 0) + (pump?.halfDepth ?? 0)).toBeGreaterThan(front);
    expect((pump?.z ?? 0) - (pump?.halfDepth ?? 0)).toBeCloseTo(joint.z);
  });
});

describe("landing over a tank", () => {
  const landed: PipeBurstDetails = {
    landings: [{ step: 100, side: 1, buck: 1 }],
  };
  const gush = pipeBurst.gushSeconds * stepsPerSecond;
  const back = pipeBurst.returnSeconds * stepsPerSecond;

  test("lies there, swings back and is free again", () => {
    expect(findTurn(landed, 99)).toMatchObject({ state: "FREE", count: 0 });
    expect(findTurn(landed, 100)).toMatchObject({ state: "GUSHING", age: 0 });
    expect(findTurn(landed, 100 + gush).state).toBe("RETURNING");
    expect(findTurn(landed, 100 + gush + back)).toMatchObject({
      state: "FREE",
      age: 0,
      count: 1,
    });
    const start = arrange({}, 1);
    // Nobody can pull it out again.
    const held = { 2: left, 3: left };
    const lying = run(start, held, gush - 1, landed, 101);
    expect(readSwing(lying)).toBe(1);
    const swinging = run(lying, {}, back / 2, landed, 100 + gush);
    expect(readSwing(swinging)).toBeGreaterThan(0.2);
    expect(readSwing(swinging)).toBeLessThan(0.8);
    const free = run(swinging, {}, back / 2 + 1, landed, 100 + gush + back / 2);
    expect(readSwing(free)).toBe(0);
  });

  test("washes away the losers, and only them", () => {
    const start = arrange(
      { 0: at(0, 0.8, 0.2, 1), 2: at(2, 0.8, 0.2, 1), 3: at(3, 0.4, 1.5, 1) },
      1,
    );
    const pawns = run(start, {}, 20, landed, 100);
    expect(readStruggle(pawns[0] as Pawn).washSteps).toBe(0);
    for (const position of [2, 3]) {
      const pawn = pawns[position] as Pawn;
      const before = start[position] as Pawn;
      expect(readStruggle(pawn).washSteps).toBeGreaterThan(0);
      expect(Math.hypot(pawn.x - before.x, pawn.z - before.z)).toBeGreaterThan(
        1.2,
      );
    }
  });

  test("counts for the team that pushed, and more every time", () => {
    const details: PipeBurstDetails = {
      landings: [
        { step: 100, side: 1, buck: 1 },
        { step: 300, side: -1, buck: 1 },
        { step: 500, side: 1, buck: 1 },
      ],
    };
    const [first, second, third] = [0, 1, 2].map(loadOf);
    expect(countWater(details, 1)).toBe((first ?? 0) + (third ?? 0));
    expect(countWater(details, -1)).toBe(second);
    expect(countWater(details, 1, 499)).toBe(first);
    expect(sideOf(0, 4)).toBe(1);
    expect(sideOf(5, 6)).toBe(-1);
  });

  test("there is always a winner, and never before the last but one", () => {
    const { loads, fullTank } = pipeBurst;
    const sum = loads.reduce((total: number, load) => total + load, 0);
    expect(2 * fullTank).toBe(sum + 1);
    expect(loads[0] + loads[1] + loads[2]).toBeLessThan(fullTank);
  });
});

describe("a round", () => {
  test.each([4, 6])("ends with a full tank for %d figures", (figureCount) => {
    const inputs = Array.from({ length: figureCount }, (_, position) =>
      position < figureCount / 2 ? right : idle,
    );
    const { rules, step } = play(figureCount, inputs);
    const half = figureCount / 2;
    const everybody = Array.from({ length: figureCount }, (_, i) => i);
    expect(rules.rank()).toEqual([
      everybody.slice(0, half),
      everybody.slice(half),
    ]);
    expect(countWater(rules.details, 1)).toBeGreaterThanOrEqual(
      pipeBurst.fullTank,
    );
    expect(step / stepsPerSecond).toBeLessThan(40);
    // From now on, it stays over the full tank.
    expect(findTurn(rules.details, step + 500).state).toBe("GUSHING");
  });

  test("without anybody who pushes, it is a draw", () => {
    const rules = createPipeBurstRules({ figureCount: 4, random: () => 0.7 });
    let { pawns } = rules;
    const inputs = pawns.map(() => idle);
    for (let step = 1; step < 900; step++) {
      pawns = rules.step(pawns, inputs, step);
    }
    expect(rules.isOver).toBe(false);
    expect(rules.rank()).toEqual([[0, 1, 2, 3]]);
  });

  test("the field for six is one and a half times as large", () => {
    const areaOf = ({ arena }: typeof small) =>
      arena.halfWidth * arena.halfDepth;
    expect(areaOf(large) / areaOf(small)).toBeCloseTo(1.5, 1);
    for (const count of [4, 6]) {
      const { arena } = findCellar(count);
      const pawns = createPlumbers(count);
      pawns.forEach((pawn, position) => {
        expect(Math.abs(pawn.x)).toBeLessThan(arena.halfWidth - bodyRadius);
        const next = pawns[position + 1];
        if (next && next.x === pawn.x) {
          expect(Math.abs(next.z - pawn.z)).toBeGreaterThan(2 * bodyRadius);
        }
      });
    }
  });
});
