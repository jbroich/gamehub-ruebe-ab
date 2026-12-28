import { describe, expect, test } from "vitest";
import {
  floodlight as floodlightLook,
  tellNews,
} from "../src/client/minigames/floodlight/floodlight.ts";
import {
  countGuards,
  countLights,
  createFloodlightMove,
  createFloodlightPawns,
  createFloodlightRules,
  findContainers,
  findGaps,
  findGlare,
  findGoal,
  findSpots,
  floodlight,
  type FloodlightDetails,
  readBeams,
  type Spot,
} from "../src/shared/minigames/floodlight.ts";
import {
  bodyRadius,
  idle,
  type Input,
  type Pawn,
} from "../src/shared/movement.ts";
import { badConnection, type Conditions, World } from "./network.ts";

const range = (count: number) =>
  Array.from({ length: count }, (_, index) => index);

type Steer = (position: number, step: number) => Partial<Input>;
const stay: Steer = () => idle;

function openYard(figureCount = 4) {
  const rules = createFloodlightRules({ figureCount, random: () => 0 });
  let pawns: readonly Pawn[] = rules.pawns;
  let step = 0;
  const yard = {
    rules,
    now: () => step,
    pawns: () => pawns,
    details: () => rules.details,
    spots: () => findSpots(pawns, figureCount),
    put(position: number, place: Spot) {
      pawns = pawns.map((pawn, at) =>
        at === position ? { ...pawn, ...place } : pawn,
      );
    },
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
  };
  return yard;
}

/** Where no light is at the beginning. */
const darkness: Spot = { x: 0, z: -2 };
const [firstLoot] = floodlight.loot.places;
const atLoot: Spot = { x: firstLoot, z: floodlight.loot.z + 0.5 };
const atStreet: Spot = { x: -6, z: floodlight.safeZ + 0.2 };

describe.each([4, 6])("with %i figures", (figureCount) => {
  test("there is always one gap more than there are lights", () => {
    const pawns = createFloodlightPawns(figureCount);
    const guards = countGuards(figureCount);
    const spots = findSpots(pawns, figureCount);
    expect(spots).toHaveLength(countLights(figureCount));
    const gaps = findGaps(figureCount);
    expect(gaps).toHaveLength(spots.length + 1);
    const dark = gaps.filter(
      (x) => findGlare({ x, z: floodlight.containers.z }, spots) === 0,
    );
    expect(dark).toEqual([gaps.at(-1)]);
    // Every thief starts in the dark, and all of them have the same way.
    for (const thief of pawns.slice(guards)) {
      expect(findGlare(thief, spots)).toBe(0);
      expect(thief.z).toBe(pawns[guards]?.z);
    }
  });

  test("everybody fits through a gap, and a light closes it", () => {
    const [first, second] = findContainers(figureCount);
    if (!first || !second) throw new Error("There have to be containers");
    const width = second.x - second.halfWidth - (first.x + first.halfWidth);
    expect(width).toBeGreaterThan(2 * bodyRadius + 0.4);
    const [gap = 0] = findGaps(figureCount);
    const spots = [{ x: gap, z: floodlight.containers.z }];
    for (const side of [-1, 1]) {
      const edge = gap + side * (width / 2 - bodyRadius);
      const { z } = floodlight.containers;
      expect(findGlare({ x: edge, z }, spots)).toBeGreaterThan(0.3);
    }
  });

  test("the thieves win as soon as they have enough", () => {
    const yard = openYard(figureCount);
    const thief = figureCount - 1;
    const goal = findGoal(figureCount);
    for (const count of range(goal)) {
      expect(yard.rules.isOver).toBe(false);
      yard.put(thief, atLoot);
      yard.pass();
      yard.put(thief, atStreet);
      yard.pass();
      expect(yard.details().stolen).toBe(count + 1);
    }
    expect(yard.rules.isOver).toBe(true);
    const guards = range(countGuards(figureCount));
    const thieves = range(figureCount).slice(guards.length);
    expect(yard.rules.rank()).toEqual([thieves, guards]);
  });

  test("otherwise, the guards win when the time is up", () => {
    const yard = openYard(figureCount);
    yard.pass(floodlight.duration - 1);
    expect(yard.rules.isOver).toBe(false);
    yard.pass();
    expect(yard.rules.isOver).toBe(true);
    expect(yard.rules.rank()[0]).toEqual(range(countGuards(figureCount)));
  });
});

describe("a guard", () => {
  test("moves one light, and all others stay where they are", () => {
    const yard = openYard();
    const before = yard.spots();
    yard.pass(30, (position) => (position === 0 ? { x: 1, z: -1 } : {}));
    const [active, ...others] = yard.spots();
    expect(active?.x).toBeGreaterThan((before[0]?.x ?? 0) + 2);
    expect(active?.z).toBeLessThan((before[0]?.z ?? 0) - 2);
    expect(others).toEqual(before.slice(1));
  });

  test("needs a new press for every other light", () => {
    const yard = openYard();
    const active = () => readBeams(yard.pawns()[0] as Pawn).active;
    yard.pass(10, () => ({ jump: true }));
    expect(active()).toBe(1);
    yard.pass(1);
    yard.pass(1, () => ({ shove: true }));
    expect(active()).toBe(2);
    yard.pass(1);
    yard.pass(1, () => ({ jump: true }));
    expect(active()).toBe(0);
  });

  test("never lights the street, and never leaves the yard", () => {
    const yard = openYard();
    yard.pass(120, () => ({ x: -1, z: 1 }));
    const [active] = yard.spots();
    expect(active?.x).toBe(-floodlight.halfWidth);
    expect(active?.z).toBeCloseTo(
      floodlight.safeZ - floodlight.light.radius,
      3,
    );
    expect(findGlare(atStreet, [{ x: 0, z: active?.z ?? 0 }])).toBe(0);
  });
});

describe("a thief", () => {
  /** In front of the first gap, which is lit. */
  function standInLight() {
    const yard = openYard();
    yard.put(1, atLoot);
    yard.pass();
    const [spot] = yard.spots();
    yard.put(1, spot ?? darkness);
    return yard;
  }

  test("is blinded after a while in the light, and loses the loot", () => {
    const yard = standInLight();
    expect(yard.details().thieves[1]?.hasLoot).toBe(true);
    yard.pass(floodlight.blindSteps - 1);
    expect(yard.details().thieves[1]?.blindedAt).toBeUndefined();
    yard.pass();
    const { hasLoot, blindedAt } = yard.details().thieves[1] ?? {};
    expect({ hasLoot, blindedAt }).toEqual({
      hasLoot: false,
      blindedAt: yard.now(),
    });
    // And cannot do anything for a while.
    const before = yard.pawns()[1];
    yard.pass(floodlight.dazedSteps - 2, () => ({ z: 1 }));
    expect(yard.pawns()[1]?.z).toBeCloseTo(before?.z ?? 0, 1);
    yard.pass(10, () => ({ z: 1 }));
    expect(yard.pawns()[1]?.z).toBeGreaterThan((before?.z ?? 0) + 0.5);
  });

  test("recovers in the dark", () => {
    const yard = standInLight();
    yard.pass(floodlight.blindSteps - 2);
    yard.put(1, darkness);
    yard.pass(2 * floodlight.blindSteps);
    const [spot] = yard.spots();
    yard.put(1, spot ?? darkness);
    yard.pass(floodlight.blindSteps - 1);
    expect(yard.details().thieves[1]?.blindedAt).toBeUndefined();
  });

  test("gets a chance to leave the light after that", () => {
    const yard = standInLight();
    const { blindSteps, dazedSteps, graceSteps } = floodlight;
    yard.pass(blindSteps + dazedSteps + graceSteps);
    const { blindedAt } = yard.details().thieves[1] ?? {};
    yard.pass(blindSteps - 1);
    expect(yard.details().thieves[1]?.blindedAt).toBe(blindedAt);
    yard.pass(2);
    expect(yard.details().thieves[1]?.blindedAt).toBeGreaterThan(
      blindedAt ?? 0,
    );
  });

  test("carries one piece at a time", () => {
    const yard = openYard();
    yard.put(1, atLoot);
    yard.pass(20);
    yard.put(1, atStreet);
    yard.pass(20);
    expect(yard.details().stolen).toBe(1);
  });
});

describe("what everybody reads", () => {
  const details: FloodlightDetails = {
    figureCount: 4,
    stolen: 3,
    thieves: [
      { hasLoot: false },
      { hasLoot: true },
      { hasLoot: false, blindedAt: 90 },
      { hasLoot: false },
    ],
    news: [
      { step: 60, kind: "SAFE", position: 1 },
      { step: 90, kind: "BLINDED", position: 2, hadLoot: true },
    ],
  };
  const names = ["Mia", "Jonas", "Lena", "Tom"];

  test("says how many pieces are gone, and who is in trouble", () => {
    const pawns = createFloodlightPawns(4);
    const [spot] = findSpots(pawns, 4);
    pawns[3] = { ...(pawns[3] as Pawn), ...spot };
    const round = floodlightLook.start(details, 4);
    const moment = {
      phase: "PLAYING",
      startsIn: 0,
      step: 96,
      seenStep: 95,
      pawns,
      winners: [],
    } as const;
    expect(names.map((_, at) => round.describePawn(at, moment))).toEqual([
      "leuchtet",
      "hat Trüffel",
      "geblendet",
      "im Licht!",
    ]);
    expect(round.readMeter(moment)).toEqual({
      value: "3 von 6",
      caption: "Kisten weg, noch 34 s",
    });
  });

  test("tells the news once they can be seen", () => {
    expect(tellNews(details.news, 59, names)).toBe("");
    expect(tellNews(details.news, 62, names)).toContain("Jonas");
    expect(tellNews(details.news, 91, names)).toContain("Lena");
    expect(tellNews(details.news, 300, names)).toBe("");
  });
});

test("a slow thief is judged by the lights on their own screen", () => {
  const good: Conditions = { ...badConnection, delayMs: 8, jitterMs: 3 };
  const rules = createFloodlightRules({ figureCount: 4, random: () => 0 });
  const world = new World({
    starts: rules.pawns,
    arena: { server: rules.step, page: () => createFloodlightMove(4) },
    conditions: [good, badConnection, badConnection, badConnection].map(
      (one) => ({ ...one, slowShare: 0 }),
    ),
    seed: 4,
  });
  let way = 1;
  let seen = 0;
  /** For how many steps the light has been on them, as their page shows it. */
  world.onFrame = (player) => {
    if (player !== 1) return;
    const shown = world.shownBy(1);
    const own = shown[1];
    if (own && findGlare(own, findSpots(shown, 4)) > 0) seen += 30 / 60;
  };
  world.readInput = (player) => {
    if (player === 0) {
      // The guard drives the light back and forth over the first gap.
      const [spot] = findSpots(world.shownBy(0), 4);
      const [gap = 0] = findGaps(4);
      const away = (spot?.x ?? gap) - gap;
      if (Math.abs(away) > 1.9) way = -Math.sign(away);
      return { ...idle, x: way };
    }
    const own = world.shownBy(1)[1];
    if (player !== 1 || !own) return idle;
    // Walks into the gap once, and then stands there.
    const [gap = 0] = findGaps(4);
    const x = Math.abs(own.x - gap) > 0.2 ? Math.sign(gap - own.x) : 0;
    return { ...idle, x, z: x === 0 && own.z > 0 ? -1 : 0 };
  };
  const catches: number[] = [];
  let known = 0;
  while (world.now < 20_000) {
    world.run(33);
    const blindedAt = rules.details.thieves[1]?.blindedAt ?? 0;
    if (blindedAt === known) continue;
    known = blindedAt;
    catches.push(seen);
    seen = 0;
  }
  expect(catches.length).toBeGreaterThan(2);
  // Never before they have really seen it long enough.
  for (const steps of catches) {
    expect(steps).toBeGreaterThan(floodlight.blindSteps - 3);
  }
});
