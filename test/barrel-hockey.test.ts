import { describe, expect, test } from "vitest";
import {
  axleOf,
  type Barrel,
  barrelHockey as numbers,
  type BarrelHockeyDetails,
  createBarrelHockeyRules,
  doubleStep,
  findContact,
  type Goal,
  lastStep,
  readBarrel,
  readBarrels,
  Rink,
} from "../src/shared/minigames/barrel-hockey.ts";
import { packPawn, unpackPawn } from "../src/shared/messages.ts";
import {
  bodyRadius,
  idle,
  type Input,
  type Pawn,
  stepsPerSecond,
} from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { createWanderers } from "./network.ts";

const figureCounts = [4, 6];
const right: Input = { ...idle, x: 1 };
/** As it lies in front of somebody who looks to the right. */
const crosswise = 0;
const lengthwise = 0.25;

/** A pawn that carries another barrel. */
function giveBarrel(pawn: Pawn, barrel: Partial<Barrel>): Pawn {
  const { ride } = pawn;
  const known = { ...readBarrel([pawn]), y: 0, ...barrel };
  return {
    ...pawn,
    ride: {
      gauges: [
        known.x,
        known.y,
        known.z,
        known.velocityX,
        known.velocityY,
        known.velocityZ,
        known.turns,
        known.spin,
        known.rolled,
      ],
      marks: [
        ride?.marks[0] ?? 4,
        known.number,
        known.restSteps,
        known.touchedBy,
      ],
    },
  };
}

function startRound(
  figureCount = 4,
  barrel: Partial<Barrel> = {},
  places: Readonly<Record<number, Partial<Pawn>>> = {},
) {
  const rules = createBarrelHockeyRules({
    figureCount,
    random: createRandom(1),
  });
  // Whoever does not matter waits in a corner.
  let pawns = rules.pawns.map((pawn, position): Pawn => ({
    ...pawn,
    x: (position % 2 ? 1 : -1) * (5.5 - 1.05 * Math.floor(position / 2)),
    z: -2.9,
    ...places[position],
  }));
  pawns[0] = giveBarrel(pawns[0] as Pawn, { x: 0, z: 0, ...barrel });
  let step = 0;
  return {
    rules,
    rink: rules.rink,
    barrel: () => readBarrel(pawns),
    barrels: () => readBarrels(pawns),
    giveSecond(second: Partial<Barrel>) {
      pawns = pawns.map((pawn, position) =>
        position === 1 ? giveBarrel(pawn, second) : pawn,
      );
    },
    pawn: (position: number) => pawns[position] as Pawn,
    skipTo(next: number) {
      step = next;
    },
    pass(count: number, inputs: Readonly<Record<number, Input>> = {}) {
      const { step: play } = rules;
      for (; count > 0; count--) {
        step++;
        pawns = play(
          pawns,
          pawns.map((_, position) => inputs[position] ?? idle),
          step,
        );
      }
    },
  };
}

describe("a barrel", () => {
  test("rolls far to its side, but hardly slides lengthwise", () => {
    const wayOf = (turns: number) => {
      const { pass, barrel } = startRound(4, {
        x: -5,
        z: 1,
        turns,
        velocityX: 4,
      });
      pass(60);
      return barrel().x + 5;
    };
    const [rolled, slid] = [wayOf(crosswise), wayOf(lengthwise)];
    expect(rolled).toBeGreaterThan(5);
    expect(slid).toBeLessThan(1.5);
    expect(slid).toBeGreaterThan(0.5);
  });

  test("turns if somebody hits one of its ends", () => {
    const { pass, barrel } = startRound(
      4,
      { turns: crosswise },
      { 2: { x: -1.1, z: 0.6 } },
    );
    pass(12, { 2: right });
    expect(Math.abs(barrel().spin)).toBeGreaterThan(0.1);
    const { x } = axleOf(barrel());
    expect(Math.abs(x)).toBeGreaterThan(0.1);
  });

  test("goes where somebody shoves it, and not any faster with two", () => {
    const place = { x: -1.3, facingX: 1, facingZ: 0 };
    const speedWith = (helpers: number[]) => {
      const places = { 2: { ...place, z: 0.3 }, 1: { ...place, z: -0.75 } };
      const { pass, barrel } = startRound(4, { turns: crosswise }, places);
      const shove = { ...right, shove: true };
      pass(1, Object.fromEntries(helpers.map((helper) => [helper, shove])));
      expect(barrel().touchedBy).toBe(helpers.at(-1));
      return barrel().velocityX;
    };
    const alone = speedWith([2]);
    expect(alone).toBeGreaterThan(8);
    expect(speedWith([1, 2])).toBeLessThan(alone + 1.5);
  });

  test("cannot be shoved from too far away, or behind the back", () => {
    for (const { x, facingX } of [
      { x: -2.4, facingX: 1 },
      { x: -1.3, facingX: -1 },
    ]) {
      const place = { x, z: 0, facingX, facingZ: 0 };
      const { pass, barrel } = startRound(4, {}, { 2: place });
      pass(1, { 2: { ...idle, shove: true } });
      expect(barrel().velocityX).toBeCloseTo(0);
    }
  });

  test("flattens whoever is in its way, but nobody who jumps", () => {
    const roll = { x: -2, z: 0, turns: crosswise, velocityX: 9 };
    const meet = (input: Input) => {
      const { pass, pawn, barrel } = startRound(4, roll, {
        3: { x: 0.6, z: 0 },
      });
      let mostStagger = 0;
      for (let step = 0; step < 16; step++) {
        pass(1, { 3: input });
        mostStagger = Math.max(mostStagger, pawn(3).staggerSteps);
      }
      return { mostStagger, speed: barrel().velocityX };
    };
    const hit = meet(idle);
    expect(hit.mostStagger).toBe(numbers.flattenSteps);
    // It costs some speed, but it goes on.
    expect(hit.speed).toBeGreaterThan(3);
    const missed = meet({ ...idle, jump: true });
    expect(missed.mostStagger).toBe(0);
    expect(missed.speed).toBeGreaterThan(hit.speed);
  });

  test.each(figureCounts)(
    "never leaves the ice, however wild (%i)",
    (count) => {
      const { pass, barrel, pawn, rink } = startRound(count);
      const wander = createWanderers(4, { shoveShare: 0.7, jumpShare: 0.1 });
      const { goalDepth, barrel: kind } = numbers;
      const { halfDepth } = rink;
      for (let step = 1; step < 1500; step++) {
        const inputs = Object.fromEntries(
          Array.from({ length: count }, (_, player) => {
            const input = wander(player, step * 33);
            const { x, z } = barrel();
            const me = pawn(player);
            // Half of the time, everybody is after the barrel.
            return [
              player,
              step % 100 < 50
                ? input
                : {
                    ...input,
                    x: Math.sign(Math.round(x - me.x)),
                    z: Math.sign(Math.round(z - me.z)),
                  },
            ];
          }),
        );
        pass(1, inputs);
        const { x, z, spin } = barrel();
        expect(Math.abs(z)).toBeLessThan(halfDepth - kind.radius + 0.25);
        expect(Math.abs(x)).toBeLessThan(rink.halfWidth + goalDepth);
        expect(Math.abs(spin)).toBeLessThanOrEqual(kind.fastestTurn);
        expect([x, z, spin].every(Number.isFinite)).toBe(true);
      }
    },
  );

  test("never ends up inside of somebody", () => {
    const { pass, barrel, pawn } = startRound(4, { turns: 0.1 });
    for (let step = 0; step < 120; step++) {
      pass(1, { 2: { ...idle, x: 0.8, z: 0.55 } });
      const { distance } = findContact(barrel(), pawn(2));
      const closest = bodyRadius + numbers.barrel.radius;
      expect(distance).toBeGreaterThan(closest - 0.2);
    }
  });
});

describe("a goal", () => {
  const shot = { x: 4.6, z: 0, turns: crosswise, velocityX: 9 };

  test("counts once, for whoever has shot it", () => {
    const { pass, rink, barrel } = startRound(4, { ...shot, touchedBy: 1 });
    pass(20);
    const [goal, ...others] = rink.details.goals;
    expect(goal).toMatchObject({ team: 0, by: 1, worth: 1, barrel: 0 });
    expect(others).toEqual([]);
    expect([rink.countGoals(0), rink.countGoals(1)]).toEqual([1, 0]);
    pass(10);
    expect(rink.details.goals).toHaveLength(1);
    expect(barrel().number).toBe(0);
  });

  test("counts twice in the last seconds", () => {
    const { pass, rink, skipTo } = startRound(4, {
      ...shot,
      x: -4.6,
      velocityX: -9,
    });
    skipTo(doubleStep);
    pass(20);
    expect(rink.countGoals(1)).toBe(2);
  });

  test("brings a new barrel, close to the goal of whoever leads", () => {
    const { pass, barrel, rink } = startRound(4, shot);
    pass(20 + numbers.pauseSteps + 5);
    expect(barrel().number).toBe(1);
    expect(barrel().x).toBe(-numbers.dropDistance);
    expect(barrel().y).toBeGreaterThan(0);
    // Nobody waits for longer than that.
    pass(1.2 * stepsPerSecond);
    expect(barrel().y).toBe(0);
    expect(rink.details.goals).toHaveLength(1);
  });

  test("does not count next to the posts", () => {
    const { pass, rink, barrel } = startRound(4, { ...shot, z: 2.9 });
    pass(30);
    expect(rink.details.goals).toEqual([]);
    expect(barrel().velocityX).toBeLessThan(0);
  });
});

describe("the end", () => {
  const goal = (team: 0 | 1, number = 0): Goal => ({
    step: 1,
    team,
    by: -1,
    worth: 1,
    barrel: 0,
    number,
  });

  test("comes after the time, if somebody leads", () => {
    const { rules, rink, pass, skipTo } = startRound(6);
    rink.details = { ...rink.details, goals: [goal(1)] };
    skipTo(lastStep - 2);
    pass(1);
    expect(rules.isOver).toBe(false);
    pass(1);
    expect(rules.isOver).toBe(true);
    expect(rules.rank()).toEqual([
      [3, 4, 5],
      [0, 1, 2],
    ]);
  });

  test("waits for the next goal if nobody does", () => {
    const { rules, pass, skipTo } = startRound(4);
    skipTo(lastStep);
    pass(3);
    expect(rules.isOver).toBe(false);
    pass(numbers.overtimeSeconds * stepsPerSecond);
    expect(rules.isOver).toBe(true);
    expect(rules.rank()).toEqual([[0, 1, 2, 3]]);
  });

  test("comes at once with enough goals", () => {
    const { rules, rink, pass } = startRound(4);
    const goals = Array.from({ length: numbers.goalsToWin }, (_, at) =>
      goal(0, at),
    );
    rink.details = { ...rink.details, goals };
    pass(1);
    expect(rules.isOver).toBe(true);
    expect(rules.rank()).toEqual([
      [0, 1],
      [2, 3],
    ]);
  });
});

describe("two barrels", () => {
  test("only come with six, each in its own place", () => {
    const [first, second, ...others] = startRound(6).barrels();
    expect(others).toEqual([]);
    expect(second?.z).toBe(numbers.dropRow);
    expect(first?.number).toBe(0);
    expect(startRound(4).barrels()).toHaveLength(1);
  });

  test("push each other away, and none of them gets lost", () => {
    const { pass, barrels, giveSecond } = startRound(6, {
      x: -1.5,
      velocityX: 6,
      turns: crosswise,
    });
    giveSecond({ x: 0.4, z: 0, turns: crosswise });
    pass(12);
    const [first, second] = barrels();
    expect(second?.velocityX).toBeGreaterThan(2);
    expect(first?.velocityX).toBeLessThan(3);
    const gap = (second?.x ?? 0) - (first?.x ?? 0);
    expect(gap).toBeGreaterThan(2 * numbers.barrel.radius - 0.05);
  });

  test("both count, also in the same step", () => {
    const shot = { velocityX: 9, turns: crosswise, x: 6.8 };
    const { pass, rink, giveSecond } = startRound(6, { ...shot, z: -1.2 });
    giveSecond({ ...shot, z: 1.2 });
    pass(20);
    expect(rink.details.goals.map(({ barrel }) => barrel)).toEqual([0, 1]);
    expect(rink.countGoals(0)).toBe(2);
  });
});

test("only knows two teams of the same size", () => {
  const details = { figureCount: 5, drops: [], goals: [] };
  expect(() => new Rink(details)).toThrow(RangeError);
});

test.each(figureCounts)("both sides come to the same result (%i)", (count) => {
  const rules = createBarrelHockeyRules({
    figureCount: count,
    random: createRandom(5),
  });
  const page = new Rink(rules.rink.details);
  const readInput = createWanderers(3, { shoveShare: 0.5, jumpShare: 0.2 });
  const { step: play } = rules;
  let here: readonly Pawn[] = rules.pawns;
  let there: readonly Pawn[] = rules.pawns;
  for (let step = 1; step <= 900; step++) {
    const inputs = here.map((_, player) => readInput(player, step * 33));
    const text = JSON.stringify(rules.details);
    page.details = JSON.parse(text) as BarrelHockeyDetails;
    here = play(here, inputs, step);
    const moved = page.move(there, inputs, step);
    const packed = JSON.stringify(moved.map(packPawn));
    there = (JSON.parse(packed) as ReturnType<typeof packPawn>[]).map(
      unpackPawn,
    );
    expect(there).toEqual(here);
  }
});
