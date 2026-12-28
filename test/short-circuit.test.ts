import { describe, expect, test, vi } from "vitest";
import {
  createShortCircuitRules,
  createWaitingPawns,
  drawLivePlates,
  findGoalSide,
  findPlate,
  findPlateCenter,
  findSchedule,
  findTouchedPlate,
  floorHalfWidth,
  isAcross,
  moveAcross,
  shortCircuit,
  type ShortCircuitDetails,
} from "../src/shared/minigames/short-circuit.ts";
import {
  bodyRadius,
  createPawn,
  hasFallen,
  idle,
  type Input,
  type Pawn,
  shoveSpeed,
  stepsPerSecond,
} from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { badConnection, createWanderers, World } from "./network.ts";

vi.setConfig({ testTimeout: 30_000 });

const { columnCount, rowCount, plateSize, rounds } = shortCircuit;
const range = (count: number) => Array.from({ length: count }, (_, i) => i);
const everyPlate = range(columnCount * rowCount);
const right: Input = { ...idle, x: 1 };

function neighborsOf(plate: number): number[] {
  const column = plate % columnCount;
  return [
    ...(column > 0 ? [plate - 1] : []),
    ...(column < columnCount - 1 ? [plate + 1] : []),
    plate - columnCount,
    plate + columnCount,
  ].filter((next) => everyPlate.includes(next));
}

/** How many plates the shortest way has, or Infinity if there is none. */
function measureWay(live: ReadonlySet<number>): number {
  let reached = everyPlate.filter(
    (plate) => plate % columnCount === 0 && !live.has(plate),
  );
  const known = new Set(reached);
  for (let length = 1; reached.length > 0; length++) {
    if (reached.some((plate) => plate % columnCount === columnCount - 1)) {
      return length;
    }
    reached = reached
      .flatMap(neighborsOf)
      .filter((plate) => !live.has(plate) && !known.has(plate));
    reached.forEach((plate) => known.add(plate));
  }
  return Infinity;
}

/** A round in which somebody else decides where everybody stands. */
function start(figureCount = 2, seed = 1) {
  const rules = createShortCircuitRules({
    figureCount,
    random: createRandom(seed),
  });
  let pawns: readonly Pawn[] = rules.pawns;
  let step = 0;
  let live: readonly number[] = [];
  return {
    rules,
    get pawns() {
      return pawns;
    },
    get step() {
      return step;
    },
    /** The plates that were lit last. */
    get live() {
      return live;
    },
    place(position: number, place: { x: number; z: number }) {
      pawns = pawns.map((pawn, index) =>
        index === position ? createPawn(place.x, place.z) : pawn,
      );
    },
    passTo(last: number, inputs: readonly Input[] = []) {
      while (step < last && !rules.isOver) {
        pawns = rules.step(pawns, inputs, ++step);
        live = rules.details.live ?? live;
      }
    },
  };
}

const goalPlace = { x: floorHalfWidth + 1, z: 0 };

describe("the live plates", () => {
  test("always leave a way across, but never a straight one", () => {
    for (const [number, { liveCount }] of rounds.entries()) {
      const drawn = new Set<string>();
      for (const seed of range(60)) {
        const live = drawLivePlates(createRandom(seed), number);
        expect(live.size).toBe(liveCount);
        const length = measureWay(live);
        expect(length).toBeGreaterThan(columnCount);
        expect(length).toBeLessThanOrEqual(shortCircuit.longestWay);
        for (const row of range(rowCount)) {
          const isBlocked = range(columnCount).some((column) =>
            live.has(row * columnCount + column),
          );
          expect(isBlocked).toBe(true);
        }
        drawn.add([...live].toSorted().join());
      }
      expect(drawn.size).toBeGreaterThan(50);
    }
  });

  test("get more, and there is less time to remember and to walk", () => {
    rounds.forEach((round, number) => {
      const before = rounds[number - 1];
      if (!before) return;
      expect(round.liveCount).toBeGreaterThan(before.liveCount);
      expect(round.flashSteps).toBeLessThan(before.flashSteps);
      expect(round.walkSteps).toBeLessThan(before.walkSteps);
    });
  });

  test("are only known to pages while everybody can see them", () => {
    const { rules, pawns } = start(3);
    const { darkAt } = findSchedule(rules.details.round);
    const { startsAt } = rules.details.round;
    const lit: number[] = [];
    let current: readonly Pawn[] = pawns;
    for (let step = 1; !rules.isOver; step++) {
      expect(Object.keys(rules.details).toSorted()).toEqual(
        rules.details.live ? ["live", "places", "round"] : ["places", "round"],
      );
      current = rules.step(current, [], step);
      if (rules.details.live) lit.push(step);
    }
    expect(lit).toEqual(
      range(darkAt - startsAt).map((passed) => startsAt + passed),
    );
    expect(rules.details.live).toBeUndefined();
  });

  test("are no help to whoever only knows the rest of the details", () => {
    // The same round twice, except for the plates.
    const watch = (seed: number) => {
      const draw = createRandom(7);
      const secret = createRandom(seed);
      let drawn = 0;
      const rules = createShortCircuitRules({
        figureCount: 4,
        // The first four numbers decide who stands where.
        random: () => (drawn++ < 4 ? draw() : secret()),
      });
      const plates = new Set<string>();
      let current: readonly Pawn[] = rules.pawns;
      const seen = range(150).map((step) => {
        current = rules.step(current, [], step + 1);
        const { live, ...others } = rules.details;
        if (live) plates.add(live.join());
        return JSON.stringify([others, live !== undefined, current]);
      });
      return { seen, plates };
    };
    const [one, other] = [watch(1), watch(2)];
    expect(one.plates).not.toEqual(other.plates);
    expect(one.seen).toEqual(other.seen);
  });
});

describe("a plate", () => {
  test("is found by where somebody stands", () => {
    for (const plate of everyPlate) {
      const { x, z } = findPlateCenter(plate);
      expect(findPlate(createPawn(x, z))).toBe(plate);
      expect(findTouchedPlate(createPawn(x, z))).toBe(plate);
      const onSeam = createPawn(x + plateSize / 2 - 0.05, z);
      expect(findTouchedPlate(onSeam)).toBeUndefined();
    }
    expect(findPlate(createPawn(floorHalfWidth + 0.1, 0))).toBeUndefined();
    expect(findPlate(createPawn(-floorHalfWidth - 0.1, 0))).toBeUndefined();
  });

  test("only shocks whoever stands on it while it is live", () => {
    const round = start(3);
    const { opensAt } = findSchedule(round.rules.details.round);
    round.passTo(opensAt);
    const [hot = 0] = round.live;
    const cold = everyPlate.find((plate) => !round.live.includes(plate)) ?? 0;
    round.place(0, findPlateCenter(hot));
    round.place(1, findPlateCenter(cold));
    round.passTo(opensAt + 1);
    expect(round.pawns.map(hasFallen)).toEqual([true, false, false]);
    // Everybody has to see where that happened.
    const { x, z } = findPlateCenter(hot);
    expect(round.pawns[0]).toMatchObject({ x, z, velocityX: 0, velocityZ: 0 });
    expect(round.rules.isOver).toBe(false);
  });
});

describe("a round", () => {
  test("keeps everybody on the mat until the light is out", () => {
    const round = start(2);
    const { opensAt } = findSchedule(round.rules.details.round);
    round.passTo(opensAt, [right, right]);
    for (const { x } of round.pawns) {
      expect(x).toBe(-floorHalfWidth - bodyRadius);
    }
    round.passTo(opensAt + 5, [right, right]);
    expect(round.pawns[0]?.x).toBeGreaterThan(-floorHalfWidth - bodyRadius);
  });

  test("nobody jumps over a plate", () => {
    const round = { number: 0, startsAt: 0, endsAt: 500 };
    const { opensAt } = findSchedule(round);
    const jump = { ...right, jump: true };
    let pawns = [createPawn(0, 0)];
    for (const passed of range(30)) {
      pawns = moveAcross(pawns, [jump], opensAt + 1 + passed, { round });
      expect(pawns[0]?.y).toBe(0);
    }
  });

  test("ends for whoever is not across in time", () => {
    const round = start(3);
    const { endsAt } = round.rules.details.round;
    round.passTo(findSchedule(round.rules.details.round).opensAt);
    round.place(1, goalPlace);
    round.passTo(endsAt - 1);
    expect(round.pawns.some(hasFallen)).toBe(false);
    round.passTo(endsAt);
    expect(round.pawns.map(hasFallen)).toEqual([true, false, true]);
    expect(round.rules.rank()).toEqual([[1], [0, 2]]);
  });

  test("ends early once everybody is across, and then it goes back", () => {
    const round = start(2);
    const first = round.rules.details.round;
    const { opensAt } = findSchedule(first);
    round.passTo(opensAt + 10);
    round.place(0, goalPlace);
    round.place(1, { ...goalPlace, z: 2 });
    round.passTo(opensAt + 11);
    const { endsAt } = round.rules.details.round;
    expect(endsAt).toBe(opensAt + 11 + shortCircuit.arrivalSteps);
    expect(endsAt).toBeLessThan(first.endsAt);

    round.passTo(endsAt + shortCircuit.pauseSteps);
    const next = round.rules.details.round;
    expect(next).toMatchObject({
      number: 1,
      startsAt: endsAt + shortCircuit.pauseSteps,
    });
    expect(findGoalSide(first)).toBe(1);
    expect(findGoalSide(next)).toBe(-1);
    expect(round.pawns.map((pawn) => isAcross(pawn, first))).toEqual([
      true,
      true,
    ]);
    expect(round.pawns.map((pawn) => isAcross(pawn, next))).toEqual([
      false,
      false,
    ]);
  });

  test("nobody can be shoved back onto the floor once they are across", () => {
    const shove: Input = { ...idle, shove: true };
    for (const x of [0.05, 0.6, 1.2]) {
      const round = start(2);
      const { opensAt } = findSchedule(round.rules.details.round);
      round.passTo(opensAt + 1);
      round.place(0, { x: floorHalfWidth + x, z: 0 });
      round.place(1, { x: floorHalfWidth + x + 1.2, z: 0 });
      round.passTo(round.step + 40, [idle, shove]);
      const [safe] = round.pawns;
      expect(safe && hasFallen(safe)).toBe(false);
      expect(safe?.x).toBeGreaterThanOrEqual(floorHalfWidth);
      expect(round.rules.rank()).toEqual([[0, 1]]);
    }
  });

  test("whoever goes back onto the floor too early meets the current", () => {
    const round = start(3);
    const { opensAt } = findSchedule(round.rules.details.round);
    round.passTo(opensAt);
    for (const position of range(3)) {
      round.place(position, { ...goalPlace, z: 2 * (position - 1) });
    }
    round.passTo(opensAt + 1);
    round.passTo(round.rules.details.round.endsAt + 1);
    round.place(2, { x: 0, z: 0 });
    round.passTo(round.step + 1);
    expect(round.pawns.map(hasFallen)).toEqual([false, false, true]);
  });
});

describe("the ranking", () => {
  test("puts whoever lasts longer first, and the last one wins", () => {
    const round = start(4);
    const { opensAt } = findSchedule(round.rules.details.round);
    round.passTo(opensAt);
    const [hot = 0] = round.live;
    for (const position of [2, 0, 3]) {
      round.place(position, findPlateCenter(hot));
      round.passTo(round.step + 1);
    }
    expect(round.rules.isOver).toBe(true);
    expect(round.rules.rank()).toEqual([[1], [3], [0], [2]]);
    expect(round.rules.details.isOff).toBe(true);
    // The winner may stand wherever they want from now on.
    const { rules } = round;
    let pawns = [...round.pawns];
    pawns[1] = createPawn(0, 0);
    for (const passed of range(400)) {
      pawns = rules.step(pawns, [], round.step + 1 + passed);
    }
    expect(pawns[1]).toEqual(createPawn(0, 0));
  });

  test("goes by who was across first if the last round leaves several", () => {
    const round = start(3);
    const { rules } = round;
    while (!rules.isOver) {
      const current = rules.details.round;
      round.passTo(findSchedule(current).opensAt);
      const x = goalPlace.x * findGoalSide(current);
      for (const position of [1, 2, 0]) {
        round.place(position, { x, z: 2 * (position - 1) });
        round.passTo(round.step + 1);
      }
      round.passTo(rules.details.round.endsAt + shortCircuit.pauseSteps);
    }
    expect(rules.details.round.number).toBe(rounds.length - 1);
    expect(rules.rank()).toEqual([[1], [2], [0]]);
    expect(round.step / stepsPerSecond).toBeLessThan(60);
  });

  test("counts as it is while the game is still going on", () => {
    expect(start(3).rules.rank()).toEqual([[0, 1, 2]]);
  });
});

test("everybody has the same way from every place at the start", () => {
  const places = range(100).map((seed) => start(6, seed).rules.details.places);
  for (const place of range(6)) {
    const count = places.filter(([first]) => first === place).length;
    expect(count).toBeGreaterThan(5);
  }
  for (const figureCount of [2, 3, 4, 5, 6]) {
    const pawns = createWaitingPawns(range(figureCount));
    expect(new Set(pawns.map(({ x }) => x)).size).toBe(1);
    pawns.forEach(({ z }, index) => {
      const before = pawns[index - 1];
      if (before) expect(z - before.z).toBeGreaterThan(2 * bodyRadius);
    });
  }
});

/** What pages learn over time, as if the messages needed a while. */
test("with 100 ms delay, only shocks come as a surprise", () => {
  const rules = createShortCircuitRules({
    figureCount: 2,
    random: createRandom(3),
  });
  const news: { step: number; details: ShortCircuitDetails }[] = [];
  let known = rules.details;
  const world = new World({
    starts: rules.pawns.map(({ x, z }) => ({ x, z })),
    arena: {
      server: (pawns, inputs, step) => {
        const moved = rules.step(pawns, inputs, step);
        news.push({ step, details: rules.details });
        return moved;
      },
      page: () => (pawns, inputs, step) =>
        moveAcross(pawns, inputs, step, known),
    },
    conditions: badConnection,
  });
  world.readInput = createWanderers(4, { shoveShare: 0 });
  const corrections: { meters: number; isOut: boolean }[] = [];
  world.onCorrection = (player, meters) => {
    known = news.at(-4)?.details ?? known;
    const pawn = world.room.pawns[player];
    corrections.push({ meters, isOut: !pawn || hasFallen(pawn) });
  };
  world.run(9000);
  const surprises = corrections.filter(
    ({ meters, isOut }) => !isOut && meters > shoveSpeed / stepsPerSecond,
  );
  expect(corrections.length).toBeGreaterThan(100);
  expect(surprises.length / corrections.length).toBeLessThan(0.05);
});
