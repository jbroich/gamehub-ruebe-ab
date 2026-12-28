import { describe, expect, test, vi } from "vitest";
import {
  Canal,
  countHits,
  countLanes,
  createSewerPawns,
  createSewerRules,
  findCanalHalfWidth,
  findRowZ,
  sewer,
  type SewerDetails,
  type SewerObstacle,
} from "../src/shared/minigames/sewer.ts";
import { packPawn, unpackPawn } from "../src/shared/messages.ts";
import {
  bodyRadius,
  hasFallen,
  idle,
  stepsPerSecond,
  type Input,
  type Pawn,
} from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { badConnection, createWanderers, World } from "./network.ts";

/** Hundreds of whole rides take a while on a busy computer. */
vi.setConfig({ testTimeout: 30_000 });

const longestGame = 60 * stepsPerSecond;
const figureCounts = [2, 3, 4, 5, 6];
const seeds = Array.from({ length: 60 }, (_, seed) => seed);

function start(figureCount = 4, seed = 1) {
  return createSewerRules({ figureCount, random: createRandom(seed) });
}

/** Every obstacle of a ride, and when it reaches the first row. */
function listObstacles(seed: number, figureCount: number, until = longestGame) {
  const canal = new Canal(seed, figureCount);
  const arrivals = new Map<number, { step: number; seen: SewerObstacle }>();
  for (let step = 0; step < until; step++) {
    for (const obstacle of canal.obstaclesAt(step)) {
      if (obstacle.z < findRowZ(0) || arrivals.has(obstacle.id)) continue;
      arrivals.set(obstacle.id, { step, seen: obstacle });
    }
  }
  return [...arrivals.values()];
}

/** A canal in which nothing ever comes along but this. */
function meet(
  obstacle: Partial<SewerObstacle> & Pick<SewerObstacle, "kind">,
  input: (step: number, pawn: Pawn) => Partial<Input>,
  { others = [] as Pawn[], x = 0 } = {},
) {
  const canal = new Canal(1, 4);
  const [example] = listObstacles(1, 4)
    .concat(listObstacles(2, 4), listObstacles(3, 4))
    .filter(({ seen }) => seen.kind === obstacle.kind);
  if (!example) throw new Error(`There is no ${obstacle.kind}`);
  const arrival = 60;
  canal.bendAt = () => 0;
  canal.obstaclesAt = (step) => {
    const distance = canal.distanceAt(step) - canal.distanceAt(arrival);
    return [{ ...example.seen, ...obstacle, z: distance + findRowZ(0) }];
  };
  const [first] = createSewerPawns(1, 4) as [Pawn];
  let pawns: Pawn[] = [{ ...first, x }, ...others];
  const states: Pawn[] = [];
  for (let step = 1; step < arrival + 45; step++) {
    const [own] = pawns as [Pawn];
    pawns = canal.move(pawns, [{ ...idle, ...input(step, own) }], step);
    states.push(pawns[0] as Pawn);
  }
  return { pawn: pawns[0] as Pawn, pawns, states, arrival };
}

/** Somebody far away, so that the game is not decided yet. */
const bystander = createSewerPawns(1, 4).map((pawn) => ({ ...pawn, x: 2.5 }));

describe("the canal", () => {
  test("follows from its seed and the number of figures alone", () => {
    const look = (seed: number, figureCount: number) => {
      const canal = new Canal(seed, figureCount);
      return [0, 400, 1200].map((step) => canal.obstaclesAt(step));
    };
    expect(look(7, 4)).toEqual(look(7, 4));
    expect(look(8, 4)).not.toEqual(look(7, 4));
    expect(look(7, 6)).not.toEqual(look(7, 4));
  });

  test("has a lane for everybody", () => {
    expect(figureCounts.map(countLanes)).toEqual([4, 4, 4, 5, 6]);
    for (const figureCount of figureCounts) {
      const pawns = createSewerPawns(3, figureCount);
      expect(pawns).toHaveLength(figureCount);
      const places = pawns.map(({ x }) => x).toSorted((a, b) => a - b);
      const widest = findCanalHalfWidth(figureCount) - bodyRadius;
      places.forEach((x, index) => {
        expect(Math.abs(x)).toBeLessThanOrEqual(widest);
        const next = places[index + 1] ?? Infinity;
        expect(next - x).toBeGreaterThanOrEqual(2 * bodyRadius);
      });
      expect(pawns.map(countHits)).toEqual(pawns.map(() => 0));
    }
  });

  test("gets faster all the time", () => {
    const canal = new Canal(1, 4);
    let previous = 0;
    for (let step = 1; step < longestGame; step += 30) {
      const speed = canal.speedAt(step + 29);
      expect(speed).toBeGreaterThan(previous);
      previous = speed;
    }
    // Faster than anybody runs, from the first obstacle on.
    expect(canal.speedAt(sewer.calmSeconds * stepsPerSecond)).toBeGreaterThan(
      8,
    );
  });

  test("turns to both sides, and softly", () => {
    for (const seed of seeds) {
      const canal = new Canal(seed, 4);
      const bends = Array.from({ length: 600 }, (_, at) => canal.bendAt(at));
      expect(Math.min(...bends)).toBeLessThan(-0.4);
      expect(Math.max(...bends)).toBeGreaterThan(0.4);
      bends.forEach((bend, at) => {
        expect(Math.abs(bend - (bends[at - 1] ?? 0))).toBeLessThan(0.2);
      });
    }
  });

  test("shows everything long before it arrives", () => {
    const canal = new Canal(1, 4);
    const fastest = canal.speedAt(50 * stepsPerSecond);
    expect(sewer.sight / fastest).toBeGreaterThan(2);
  });
});

describe("the obstacles", () => {
  test.each(figureCounts)("always leave a way for everybody (%i)", (count) => {
    const lanes = countLanes(count);
    const kinds = new Set<string>();
    for (const seed of seeds) {
      const obstacles = listObstacles(seed, count);
      for (const { step, seen } of obstacles) {
        kinds.add(seen.kind);
        const row = obstacles.filter((other) => other.step === step);
        const bergs = row.filter((other) => other.seen.kind === "FATBERG");
        // Two of them fit into one free lane.
        expect(2 * (lanes - bergs.length)).toBeGreaterThanOrEqual(count);
        // Nobody has to do two things at once.
        expect(new Set(row.map((other) => other.seen.kind)).size).toBe(1);
        if (row.length > 1) expect(seen.kind).toBe("FATBERG");
      }
    }
    expect([...kinds].toSorted()).toEqual(["BEAM", "FATBERG", "PIPE", "RATS"]);
  });

  test("leave time to land in between, until it gets hectic", () => {
    /** From taking off until the ground, plus a moment to press a key. */
    const jump = 0.6 * stepsPerSecond + 6;
    for (const seed of seeds) {
      const steps = listObstacles(seed, 6, 25 * stepsPerSecond)
        .map(({ step }) => step)
        .filter((step, index, all) => step !== all[index - 1]);
      expect(steps[0]).toBeGreaterThan(2 * stepsPerSecond);
      steps.forEach((step, index) => {
        const previous = steps[index - 1];
        if (previous) expect(step - previous).toBeGreaterThan(jump);
      });
    }
  });

  test("rats never leave the canal", () => {
    for (const seed of seeds.slice(0, 20)) {
      const canal = new Canal(seed, 5);
      const places = new Set<number>();
      for (let step = 0; step < 900; step += 3) {
        for (const { kind, x, halfWidth } of canal.obstaclesAt(step)) {
          if (kind !== "RATS") continue;
          places.add(x);
          expect(Math.abs(x) + halfWidth).toBeLessThan(canal.halfWidth + 0.01);
        }
      }
      expect(places.size).toBeGreaterThan(20);
    }
  });
});

describe("whoever meets", () => {
  const isIn = (step: number, from: number, to: number) =>
    step >= 60 + from && step <= 60 + to;

  test("a pipe has to duck, and jumping makes it worse", () => {
    const options = { others: bystander.slice(1, 2) };
    const pipe = { kind: "PIPE" } as const;
    expect(countHits(meet(pipe, () => ({}), options).pawn)).toBe(1);
    const jumped = meet(
      pipe,
      (step) => ({ jump: isIn(step, -8, -6) }),
      options,
    );
    expect(countHits(jumped.pawn)).toBe(1);
    const ducked = meet(
      pipe,
      (step) => ({ z: isIn(step, -5, 5) ? 1 : 0 }),
      options,
    );
    expect(countHits(ducked.pawn)).toBe(0);
    expect(ducked.states.filter(({ isDucking }) => isDucking)).toHaveLength(11);
    expect(ducked.pawn.isDucking).toBeUndefined();
  });

  test("a beam has to jump, with either key", () => {
    const options = { others: bystander.slice(1, 2) };
    const beam = { kind: "BEAM" } as const;
    expect(countHits(meet(beam, () => ({ z: 1 }), options).pawn)).toBe(1);
    for (const keys of [{ jump: true }, { z: -1 }]) {
      const { pawn, states } = meet(
        beam,
        (step) => (isIn(step, -8, -6) ? keys : {}),
        options,
      );
      expect(Math.max(...states.map(({ y }) => y))).toBeGreaterThan(1);
      expect(countHits(pawn)).toBe(0);
    }
  });

  test("a fatberg has to get out of its lane", () => {
    const options = { others: bystander.slice(1, 2) };
    const berg = { kind: "FATBERG", x: 0 } as const;
    expect(countHits(meet(berg, () => ({}), options).pawn)).toBe(1);
    const jump = (step: number) => ({ jump: isIn(step, -8, -6) });
    expect(countHits(meet(berg, jump, options).pawn)).toBe(1);
    const evade = (_: number, { x }: Pawn) => ({ x: x > -1.2 ? -1 : 0 });
    expect(countHits(meet(berg, evade, options).pawn)).toBe(0);
  });

  test("anything slides back by exactly one row, and only once", () => {
    const options = { others: bystander.slice(1, 2) };
    const { states, pawn } = meet({ kind: "BEAM" }, () => ({}), options);
    expect(pawn.z).toBe(findRowZ(1));
    expect(pawn.velocityZ).toBe(0);
    const rows = states.map(({ z }) => z);
    rows.forEach((z, index) => {
      const step = z - (rows[index - 1] ?? z);
      expect(step).toBeGreaterThanOrEqual(0);
      expect(step).toBeLessThan(0.25);
    });
    // Already on the way, it counts.
    const sliding = states.filter(({ velocityZ }) => velocityZ > 0);
    expect(sliding.length).toBeGreaterThan(5);
    expect(new Set(sliding.map(countHits))).toEqual(new Set([1]));
  });

  test("anything in the last row is out", () => {
    const { pawns: starts } = start(2);
    const rules = start(2);
    const canal = rules.canal;
    canal.obstaclesAt = () => [
      {
        id: 1,
        kind: "PIPE",
        x: 0,
        z: findRowZ(2),
        halfWidth: 9,
        halfDepth: 0.3,
        bottom: 1,
        top: 2,
      },
    ];
    const last = { ...(starts[0] as Pawn), z: findRowZ(2) };
    const moved = rules.step([last, starts[1] as Pawn], [], 90);
    expect(hasFallen(moved[0] as Pawn)).toBe(true);
    expect(countHits(moved[0] as Pawn)).toBe(sewer.rowCount);
    expect(rules.isOver).toBe(true);
    expect(rules.rank()).toEqual([[1], [0]]);
    expect(rules.details).toMatchObject({ endsAt: 90 + sewer.runOutSteps });
    // From here on, nothing can happen to the winner.
    const winner = { ...(moved[1] as Pawn), z: findRowZ(2) };
    const later = rules.step([moved[0] as Pawn, winner], [], 91);
    expect(hasFallen(later[1] as Pawn)).toBe(false);
  });
});

describe("a figure", () => {
  test("is carried out of a bend, and can steer against it", () => {
    const canal = new Canal(1, 4);
    canal.obstaclesAt = () => [];
    canal.bendAt = () => 1;
    const pawns = createSewerPawns(1, 2).map((pawn) => ({ ...pawn, x: 0 }));
    const [first, second] = [
      { ...(pawns[0] as Pawn), z: findRowZ(0) },
      { ...(pawns[1] as Pawn), z: findRowZ(2) },
    ];
    let current = [first, second];
    for (let step = 300; step < 315; step++) {
      current = canal.move(current, [idle, { ...idle, x: 1 }], step);
    }
    // To the right means that everybody drifts to the left.
    expect(current[0]?.x).toBeLessThan(-0.5);
    expect(current[1]?.x).toBeGreaterThan(0.5);
  });

  test("can shove a neighbour, who then cannot duck", () => {
    const canal = new Canal(1, 4);
    canal.obstaclesAt = () => [];
    canal.bendAt = () => 0;
    const [one, other] = createSewerPawns(1, 2) as [Pawn, Pawn];
    let current = [
      { ...one, x: 0 },
      { ...other, x: 1.4 },
    ];
    const down = { ...idle, z: 1 };
    const shove = { ...idle, x: 1, shove: true };
    current = canal.move(current, [shove, down], 1);
    current = canal.move(current, [idle, down], 2);
    expect(current[1]?.staggerSteps).toBeGreaterThan(0);
    expect(current[1]?.isDucking).toBeUndefined();
    for (let step = 3; step < 20; step++) {
      current = canal.move(current, [idle, down], step);
    }
    expect(current[1]?.x).toBeGreaterThan(2);
    expect(current[1]?.isDucking).toBe(true);
    // Nobody changes their row without being hit.
    expect(current.map(({ z }) => z)).toEqual([findRowZ(0), findRowZ(0)]);
  });

  test("makes room for whoever is thrown back onto it", () => {
    const canal = new Canal(1, 4);
    canal.obstaclesAt = () => [];
    canal.bendAt = () => 0;
    const [one, other] = createSewerPawns(1, 2) as [Pawn, Pawn];
    let current: Pawn[] = [
      { ...one, x: 1, z: findRowZ(0), velocityZ: sewer.throwSpeed },
      { ...other, x: 1, z: findRowZ(1) },
    ];
    for (let step = 1; step < 30; step++) {
      current = canal.move(current, [], step);
    }
    const [thrown, waiting] = current as [Pawn, Pawn];
    expect(thrown.z).toBe(findRowZ(1));
    expect(waiting.z).toBe(findRowZ(1));
    const distance = Math.abs(thrown.x - waiting.x);
    expect(distance).toBeGreaterThan(2 * bodyRadius - 0.01);
  });
});

describe("the ranking", () => {
  test("puts whoever lasts longer first", () => {
    for (const figureCount of figureCounts) {
      const rules = start(figureCount, 5);
      let { pawns } = rules;
      const order: number[] = [];
      for (let step = 1; !rules.isOver; step++) {
        const before = pawns;
        pawns = rules.step(pawns, [], step);
        pawns.forEach((pawn, position) => {
          const wasThere = !hasFallen(before[position] as Pawn);
          if (hasFallen(pawn) && wasThere) order.push(position);
        });
        expect(step).toBeLessThan(longestGame);
      }
      const ranking = rules.rank();
      expect(ranking.flat().toSorted()).toEqual(
        Array.from({ length: figureCount }, (_, position) => position),
      );
      const gone = new Set(order);
      for (const winner of ranking[0] ?? []) {
        // Alone at the end, or together with the last ones.
        expect(!gone.has(winner) || (ranking[0]?.length ?? 0) > 1).toBe(true);
      }
    }
  });
});

test("after the end, the ride goes on calmly", () => {
  const canal = new Canal(4, 4);
  const endsAt = 1000;
  const speed = canal.speedAt(endsAt);
  canal.endsAt = endsAt;
  expect(canal.speedAt(endsAt)).toBe(speed);
  let previous = canal.distanceAt(endsAt);
  for (let step = endsAt + 1; step < endsAt + 150; step++) {
    const distance = canal.distanceAt(step);
    expect(distance).toBeGreaterThan(previous);
    previous = distance;
  }
  expect(canal.speedAt(endsAt + 100)).toBeCloseTo(sewer.victorySpeed, 1);
});

test.each([4, 6])("both sides come to the same result (%i)", (count) => {
  const rules = start(count, 3);
  const { seed, figureCount } = rules.details as SewerDetails;
  const readInput = createWanderers(3, { shoveShare: 0.2, jumpShare: 0.3 });
  const canal = new Canal(seed, figureCount);
  let here = rules.pawns;
  let there = createSewerPawns(seed, figureCount);
  for (let step = 1; step <= 1000; step++) {
    const inputs = here.map((_, player) => readInput(player, step * 33));
    here = rules.step(here, inputs, step);
    canal.endsAt = (rules.details as SewerDetails).endsAt ?? Infinity;
    there = canal.move(there, inputs, step);
    const text = JSON.stringify(there.map(packPawn));
    there = (JSON.parse(text) as ReturnType<typeof packPawn>[]).map(unpackPawn);
    expect(there).toEqual(here);
  }
});

test("with 100 ms delay, ducking and jumping are predicted correctly", () => {
  const rules = start(2, 5);
  const { seed, figureCount } = rules.details as SewerDetails;
  const canals = rules.pawns.map(() => new Canal(seed, figureCount));
  const world = new World({
    starts: rules.pawns.map(({ x, z }) => ({ x, z })),
    arena: {
      server: rules.step,
      page: (player) => (canals[player] as Canal).move,
    },
    conditions: badConnection,
  });
  world.readInput = (player) => {
    const canal = canals[player] as Canal;
    const own = world.shownBy(player)[player];
    const mirror = world.pages[player]?.mirror;
    const step = Math.round(mirror?.visibleSteps.own ?? 0);
    const next = canal.obstaclesAt(step).find(({ z }) => z < (own?.z ?? 0));
    if (!own || !next) return idle;
    const seconds = (own.z - next.z) / Math.max(1, canal.speedAt(step));
    if (seconds > 0.33) return idle;
    return next.kind === "PIPE"
      ? { ...idle, z: 1 }
      : { ...idle, jump: true, x: next.x > own.x ? -1 : 1 };
  };
  const corrections: number[] = [];
  const seen = { ducks: 0, highest: 0 };
  world.run(3000);
  world.onCorrection = (_, meters) => corrections.push(meters);
  world.onFrame = (player) => {
    const own = world.shownBy(player)[player];
    if (own?.isDucking) seen.ducks++;
    seen.highest = Math.max(seen.highest, own?.y ?? 0);
  };
  world.run(14_000);
  expect(seen.ducks).toBeGreaterThan(20);
  expect(seen.highest).toBeGreaterThan(1);
  const wrong = corrections.filter((meters) => meters > 0);
  expect(wrong.length / corrections.length).toBeLessThan(0.05);
});
