import { describe, expect, test } from "vitest";
import {
  findHam,
  type Hazard,
  type HazardKind,
  hazardKinds,
  iceRamp,
  IceRamp,
} from "../src/shared/minigames/ice-ramp.ts";
import {
  createTrayRideRules,
  createTrays,
  guessRider,
  rankTrays,
  readTray,
  trayRadius,
  trayRide,
  TrayRun,
  wayOf,
} from "../src/shared/minigames/tray-ride.ts";
import { idle, type Input, type Pawn } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { createWanderers } from "./network.ts";
import { range } from "./bots.ts";

const seeds = range(12);
const press = (changes: Partial<Input>): Input => ({ ...idle, ...changes });

/** A straight and empty ramp, except for what a test puts there. */
function createRun(hazards: readonly Hazard[] = [], figureCount = 4) {
  const run = new TrayRun({ seed: 1, figureCount });
  Object.assign(run.ramp, {
    hazards,
    glosses: [],
    centerAt: () => 0,
    leanAt: () => 0,
  });
  return run;
}

/** Puts somebody onto the ice who already slides. */
function place(run: TrayRun, x: number, way: number): Pawn {
  const [pawn] = createTrays({ seed: 1, figureCount: 4 });
  if (!pawn) throw new Error("There should be somebody");
  const moved = { ...pawn, x, z: -way, velocityZ: -trayRide.speed };
  return { ...moved, y: run.groundAt(moved) };
}

/** Lets everybody hold their keys for some steps. */
function slide(
  run: TrayRun,
  pawns: readonly Pawn[],
  steps: number,
  steer: (step: number) => readonly Input[] = () => [],
): Pawn[][] {
  const states = [[...pawns]];
  for (const step of range(steps)) {
    const latest = states.at(-1) ?? [];
    const inputs = pawns.map((_, position) => steer(step)[position] ?? idle);
    states.push(run.move(latest, inputs, step + 1));
  }
  return states;
}

describe("every ramp", () => {
  test.each([2, 3, 4, 5, 6])("has a way through, for %i", (figureCount) => {
    const seen = new Set<HazardKind>();
    for (const seed of seeds) {
      const ramp = new IceRamp(seed, figureCount);
      const rows = Map.groupBy(ramp.hazards, ({ row }) => row);
      let before: { way: number; kind: HazardKind } | undefined;
      for (const row of rows.values()) {
        const [first] = row;
        if (!first) continue;
        seen.add(first.kind);
        expect(first.kind).not.toBe(before?.kind);
        // Two seconds from one thing to the next one, or almost.
        expect(first.way - (before?.way ?? 0)).toBeGreaterThan(13);
        before = first;
        expect(findFreeWidth(ramp, row)).toBeGreaterThan(1.7);
      }
      expect(before?.way).toBeLessThan(iceRamp.length - 9);
    }
    expect(seen).toEqual(new Set(hazardKinds));
  });

  test("bends, but never faster than a tray can follow", () => {
    for (const seed of seeds) {
      const ramp = new IceRamp(seed, 4);
      const leans = range(iceRamp.length).map((way) => ramp.leanAt(way));
      expect(Math.max(...leans.map(Math.abs))).toBeGreaterThan(0.2);
      expect(Math.max(...leans.map(Math.abs)) * trayRide.speed).toBeLessThan(
        trayRide.steering.speed,
      );
      expect(ramp.centerAt(0)).toBeCloseTo(0);
      expect(ramp.centerAt(iceRamp.length + 9)).toBeCloseTo(0);
    }
  });

  test("goes down all the way to the boxes", () => {
    const ramp = new IceRamp(1, 4);
    for (const way of range(iceRamp.length)) {
      expect(ramp.floorAt(way + 1)).toBeLessThan(ramp.floorAt(way));
    }
    expect(ramp.floorAt(iceRamp.length + 9)).toBe(0);
  });
});

/** How wide the widest hole between everything in a row is, for a tray. */
function findFreeWidth(ramp: IceRamp, row: readonly Hazard[]): number {
  let widest = 0;
  let free = 0;
  const way = row[0]?.way ?? 0;
  const limit = ramp.halfWidth;
  for (let aside = -limit; aside <= limit; aside += 0.05) {
    const x = ramp.centerAt(way) + aside;
    const isFree = row.every((hazard) => {
      const distance = Math.abs(x - hazard.x);
      if (hazard.kind === "GAP") return distance < hazard.halfWidth;
      if (hazard.kind === "FORKLIFT") return distance > hazard.halfWidth;
      const isBlock = hazard.kind === "BLOCK";
      return distance > (isBlock ? iceRamp.block : iceRamp.ham.radius);
    });
    free = isFree ? free + 0.05 : 0;
    widest = Math.max(widest, free);
  }
  return widest;
}

describe("a tray", () => {
  test("goes on sliding after the key is up, and needs time to turn", () => {
    const run = createRun();
    const start = place(run, 0, 20);
    const states = slide(run, [start], 40, (step) => [
      press({ x: step < 8 ? 1 : 0 }),
    ]);
    const letGo = states[8]?.[0];
    const later = states[24]?.[0];
    expect(letGo?.velocityX).toBeGreaterThan(3);
    expect(later?.velocityX).toBeGreaterThan(1.5);
    expect((later?.x ?? 0) - (letGo?.x ?? 0)).toBeGreaterThan(1.2);
    const back = slide(run, [letGo as Pawn], 20, () => [press({ x: -1 })]);
    const turned = back.findIndex(([pawn]) => (pawn?.velocityX ?? 0) < 0);
    expect(turned).toBeGreaterThan(5);
  });

  test("bounces off the snow, which costs speed if it was a hard hit", () => {
    const run = createRun();
    const start = place(run, 1, 20);
    const states = slide(run, [start], 60, () => [press({ x: 1 })]);
    const speeds = states.map(([pawn]) => -(pawn?.velocityZ ?? 0));
    expect(Math.min(...speeds)).toBeLessThan(0.7 * trayRide.speed);
    for (const [pawn] of states) {
      expect(pawn?.x).toBeLessThanOrEqual(
        run.ramp.halfWidth - trayRadius + 0.01,
      );
    }
  });

  test("gets faster on bare ice, and if it is far behind", () => {
    const run = createRun();
    const start = place(run, 0, 20);
    const speedOf = (pawns: readonly Pawn[]) =>
      -(slide(run, pawns, 30).at(-1)?.[0]?.velocityZ ?? 0);
    expect(speedOf([start])).toBeCloseTo(trayRide.speed);
    expect(speedOf([start, place(run, 3, 26)])).toBeGreaterThan(
      1.1 * trayRide.speed,
    );
    Object.assign(run.ramp, { glosses: [{ way: 24, x: 0 }] });
    expect(speedOf([start])).toBeGreaterThan(1.1 * trayRide.speed);
  });
});

describe("whatever is in the way", () => {
  const way = 30;
  const things: readonly Hazard[] = [
    { kind: "BLOCK", row: 0, way, x: 0 },
    { kind: "FORKLIFT", row: 0, way, x: 1, halfWidth: 2, side: 1 },
    { kind: "HAM", row: 0, way, x: 0, beat: 0 },
    { kind: "GAP", row: 0, way, x: 3, halfWidth: 1 },
  ];

  test.each(things)("throws somebody off their tray: $kind", (hazard) => {
    const run = createRun([hazard]);
    // Right below the ham when they get there.
    if (hazard.kind === "HAM") Object.assign(hazard, { beat: -36 / 102 });
    const states = slide(run, [place(run, 0, way - 8)], 150);
    const crashed = states.filter(([pawn]) => pawn && readTray(pawn).crash);
    expect(crashed.length).toBeGreaterThan(trayRide.crash.steps - 3);
    expect(crashed.length).toBeLessThanOrEqual(trayRide.crash.steps);
    // They lose time, but they get on and nothing hits them twice.
    const end = states.at(-1)?.[0];
    expect(wayOf(end as Pawn)).toBeGreaterThan(way + 12);
    expect(end?.velocityZ).toBeCloseTo(-trayRide.speed);
    const free = slide(createRun(), [place(run, 0, way - 8)], 150);
    const lost = wayOf(free.at(-1)?.[0] as Pawn) - wayOf(end as Pawn);
    expect(lost).toBeGreaterThan(3);
    expect(lost).toBeLessThan(9);
  });

  test("leaves alone whoever slides past it", () => {
    for (const hazard of things) {
      const run = createRun([hazard]);
      const x = hazard.kind === "GAP" ? 3 : -2.9;
      for (const [pawn] of slide(run, [place(run, x, way - 8)], 80)) {
        expect(readTray(pawn as Pawn).crash).toBeUndefined();
      }
    }
  });

  test("planks throw a tray over the gap", () => {
    const run = createRun([things[3] as Hazard]);
    const states = slide(run, [place(run, 3, way - 8)], 80);
    const heights = states.map(([pawn]) => run.heightOf(pawn as Pawn));
    expect(Math.max(...heights)).toBeGreaterThan(0.8);
    const landing = states.find(
      ([pawn], index) =>
        index > 0 &&
        pawn?.velocityY === 0 &&
        states[index - 1]?.[0]?.velocityY !== 0,
    )?.[0];
    expect(wayOf(landing as Pawn)).toBeGreaterThan(way + iceRamp.gap.length);
  });

  test("hams swing from side to side and come back", () => {
    const ham = { kind: "HAM", row: 0, way, x: 1, beat: 0.2 } as const;
    const places = range(120).map((step) => findHam(ham, step));
    expect(Math.max(...places)).toBeCloseTo(1 + iceRamp.ham.reach, 1);
    expect(Math.min(...places)).toBeCloseTo(1 - iceRamp.ham.reach, 1);
  });
});

describe("ramming", () => {
  test("throws whoever is hit off their line, and they spin", () => {
    const run = createRun();
    const pawns = [place(run, 0, 20), place(run, 1.5, 20)];
    const states = slide(run, pawns, 30, (step) => [
      press({ jump: step === 0 }),
    ]);
    const hit = states.find(([, other]) => other?.shovedBy === 0)?.[1];
    expect(hit?.velocityX).toBeGreaterThan(6);
    expect(hit?.staggerSteps).toBeGreaterThan(14);
    const [own, other] = states.at(-1) ?? [];
    expect(other?.x).toBeGreaterThan(2.8);
    expect(Math.abs(own?.x ?? 9)).toBeLessThan(1.6);
  });

  test("two at the same time only bounce off each other", () => {
    const run = createRun();
    const pawns = [place(run, -0.9, 20), place(run, 0.9, 20)];
    const both = [press({ x: 1, jump: true }), press({ x: -1, jump: true })];
    const states = slide(run, pawns, 20, () => both);
    for (const state of states) {
      for (const pawn of state) expect(pawn.shovedBy).toBeUndefined();
    }
  });

  test("whoever misses only throws themselves to the side", () => {
    const run = createRun();
    const states = slide(run, [place(run, 0, 20)], 12, (step) => [
      press({ x: 1, jump: step === 0 }),
    ]);
    const [own] = states.at(-1) ?? [];
    expect(own?.x).toBeGreaterThan(1.6);
    expect(own?.shoveCoolDownSteps).toBeGreaterThan(20);
  });

  test("both keys do the same, and holding one counts once", () => {
    const run = createRun();
    const lunges = (input: Partial<Input>) =>
      slide(run, [place(run, 0, 20)], 90, () => [press(input)]).filter(
        ([pawn]) => pawn?.shoveCoolDownSteps === trayRide.ram.coolDown,
      ).length;
    expect(lunges({ jump: true })).toBe(1);
    expect(lunges({ shove: true })).toBe(1);
  });
});

describe("the end", () => {
  test("whoever crosses the line first wins, then whoever got furthest", () => {
    const run = createRun();
    const { length } = iceRamp;
    const pawns = [
      place(run, 0, length - 9),
      place(run, 2, length - 1),
      place(run, -2, length - 2),
    ];
    const end = slide(run, pawns, 20).at(-1) ?? [];
    expect(end.map((pawn) => readTray(pawn).place)).toEqual([0, 1, 2]);
    expect(rankTrays(end)).toEqual([[1], [2], [0]]);
  });

  test("everybody comes to rest in the boxes, and then it is over", () => {
    const rules = createTrayRideRules(
      { figureCount: 4, random: createRandom(5) },
      iceRamp.length - 12,
    );
    let { pawns } = rules;
    let step = 0;
    while (!rules.isOver && step < 400) {
      pawns = rules.step(pawns, [], ++step);
    }
    expect(rules.isOver).toBe(true);
    for (const pawn of pawns) {
      expect(pawn.velocityZ).toBe(0);
      expect(wayOf(pawn)).toBeGreaterThan(iceRamp.length + 8);
    }
    expect(rules.rank().flat().toSorted()).toEqual([0, 1, 2, 3]);
  });

  test("nobody has to wait for whoever got lost", () => {
    const run = createRun();
    const rules = createTrayRideRules({
      figureCount: 2,
      random: createRandom(5),
    });
    let pawns: Pawn[] = [
      place(run, 0, iceRamp.length - 2),
      place(run, 0, iceRamp.length - 90),
    ];
    let step = 0;
    while (!rules.isOver) pawns = rules.step(pawns, [], ++step);
    expect(step).toBeLessThan(trayRide.overtime + 20);
    expect(rules.rank()).toEqual([[0], [1]]);
  });
});

test.each([2, 6])("a page calculates the same as the server (%i)", (count) => {
  const rules = createTrayRideRules({
    figureCount: count,
    random: createRandom(9),
  });
  const page = new TrayRun(
    rules.details as { seed: number; figureCount: number },
  );
  const wander = createWanderers(3, { shoveShare: 0.2 });
  let { pawns } = rules;
  for (const step of range(500)) {
    const inputs = pawns.map((_, player) => wander(player, step * 33));
    const guessed = page.move(pawns, inputs, step + 1);
    // What travels is text, and it has to be enough to go on.
    const known = JSON.parse(JSON.stringify(pawns)) as Pawn[];
    expect(page.move(known, inputs, step + 1)).toEqual(guessed);
    pawns = rules.step(pawns, inputs, step + 1);
    expect(guessed).toEqual(pawns);
    for (const pawn of pawns) {
      expect(pawn.y).toBeGreaterThanOrEqual(0);
      expect(page.heightOf(pawn)).toBeLessThan(2.4);
    }
  }
});

test("a page guesses that everybody keeps their finger on the key", () => {
  const track = createRun();
  const [, [pawn] = []] = slide(track, [place(track, 0, 20)], 1, () => [
    press({ x: -1 }),
  ]);
  expect(guessRider(pawn as Pawn)).toMatchObject({ x: -1, jump: false });
});
