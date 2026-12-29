import { describe, expect, test } from "vitest";
import {
  type BulkyWasteDetails,
  bulkyWaste,
  createBulkyWastePawns,
  createBulkyWasteRules,
  createYardMove,
  type Drop,
  findFlatSteps,
  findRadius,
  findWindows,
  findYard,
  isJunk,
  type JunkKind,
  junkRadius,
  worth,
} from "../src/shared/minigames/bulky-waste.ts";
import {
  bodyRadius,
  createPawn,
  idle,
  type Pawn,
  stepsPerSecond,
} from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

const nothing: BulkyWasteDetails = {
  figureCount: 4,
  drops: [],
  loose: [],
  points: [0, 0, 0, 0],
  lastHits: [],
};

function createDrop(kind: Drop["kind"], landsAt: number): Drop {
  return { id: 1, kind, x: 0, z: 0, window: 2, thrownAt: 0, landsAt };
}

/** Everybody stands still from the beginning to the end. */
function playIdle(seed: number, figureCount = 4) {
  const rules = createBulkyWasteRules({
    figureCount,
    random: createRandom(seed),
  });
  let { pawns } = rules;
  const states = [{ pawns, details: rules.details }];
  while (!rules.isOver) {
    pawns = rules.step(pawns, [], states.length);
    states.push({ pawns, details: rules.details });
  }
  return { rules, states };
}

describe("what flies out of the windows", () => {
  const drops = new Map<string, Drop>();
  const known: { step: number; drop: Drop }[] = [];
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    playIdle(seed).states.forEach(({ details }, step) => {
      for (const drop of details.drops) {
        const name = `${seed} ${drop.id}`;
        if (!drops.has(name)) known.push({ step, drop });
        drops.set(name, drop);
      }
    });
  }

  test("is known at least a second before it lands", () => {
    for (const { step, drop } of known) {
      expect(drop.thrownAt).toBe(step);
      expect(drop.landsAt - step).toBeGreaterThanOrEqual(1.2 * stepsPerSecond);
    }
  });

  test("lands inside of the yard, and comes from a window", () => {
    const { halfWidth, halfDepth } = findYard(4);
    for (const { x, z, window } of drops.values()) {
      expect(Math.abs(x)).toBeLessThanOrEqual(halfWidth - bodyRadius);
      expect(Math.abs(z)).toBeLessThanOrEqual(halfDepth - bodyRadius);
      expect(findWindows(4)[window]).toBeDefined();
    }
  });

  test("is something good more often than not, and everything comes", () => {
    const kinds = [...drops.values()].map(({ kind }) => kind);
    const bad = kinds.filter(isJunk).length / kinds.length;
    expect(bad).toBeGreaterThan(0.3);
    expect(bad).toBeLessThan(0.5);
    const all = [...Object.keys(worth), ...Object.keys(junkRadius)];
    expect(new Set(kinds)).toEqual(new Set(all));
  });

  test("ends with exactly one wardrobe, which comes last", () => {
    for (const seed of [1, 2]) {
      const own = [...drops]
        .filter(([name]) => name.startsWith(`${seed} `))
        .map(([, drop]) => drop);
      const wardrobes = own.filter(({ kind }) => kind === "WARDROBE");
      expect(wardrobes).toHaveLength(1);
      const last = Math.max(...own.map(({ landsAt }) => landsAt));
      expect(wardrobes[0]?.landsAt).toBe(last);
    }
  });
});

describe("junk", () => {
  const land = (kind: JunkKind, distance: number, steps = 1) => {
    const details = { ...nothing, drops: [createDrop(kind, 1)] };
    const move = createYardMove(() => details, 4);
    let pawns: Pawn[] = [createPawn(distance, 0)];
    for (let step = 1; step <= steps; step++) {
      pawns = move(pawns, [{ ...idle, x: 1, shove: true }], step);
    }
    return pawns[0] as Pawn;
  };

  test.each(Object.keys(junkRadius) as JunkKind[])(
    "hits whoever is in its shadow (%s)",
    (kind) => {
      const radius = findRadius(kind, 4);
      expect(findFlatSteps(land(kind, radius - 0.2))).toBe(
        bulkyWaste.flatSteps,
      );
      expect(findFlatSteps(land(kind, radius + 0.4))).toBe(0);
    },
  );

  test("keeps somebody on the ground, and then lets them go", () => {
    const { x } = land("PIANO", 0.3);
    const still = land("PIANO", 0.3, bulkyWaste.flatSteps);
    expect(still).toMatchObject({ x, velocityX: 0 });
    const later = land("PIANO", 0.3, bulkyWaste.flatSteps + 20);
    expect(findFlatSteps(later)).toBe(0);
    expect(later.x).toBeGreaterThan(1);
  });

  test("is in the way until it breaks", () => {
    const details = { ...nothing, drops: [createDrop("PIANO", 1)] };
    const move = createYardMove(() => details, 4);
    let pawns: Pawn[] = [createPawn(-2.4, 0)];
    const walk = (from: number, to: number) => {
      for (let step = from; step <= to; step++) {
        pawns = move(pawns, [{ ...idle, x: 1 }], step);
      }
      return pawns[0]?.x ?? 0;
    };
    expect(walk(1, bulkyWaste.restSteps)).toBeLessThan(-1.5);
    expect(walk(bulkyWaste.restSteps + 1, 60)).toBeGreaterThan(0);
  });

  test("lets some of the loot fly, which anybody may take", () => {
    // Seeds in which somebody has something when they are hit.
    let checked = 0;
    for (let seed = 1; seed < 30; seed++) {
      const { states } = playIdle(seed);
      states.forEach(({ details, pawns }, step) => {
        const before = states[step - 1]?.details;
        if (!before) return;
        for (const { step: at, position } of details.lastHits) {
          if (at !== step) continue;
          expect(findFlatSteps(pawns[position])).toBe(bulkyWaste.flatSteps);
          const had = before.points[position] ?? 0;
          const has = details.points[position] ?? 0;
          if (had === 0) continue;
          checked++;
          expect(has).toBeLessThan(had);
          const fresh = details.loose.filter(({ step: from }) => from === at);
          expect(fresh.length).toBeGreaterThan(0);
        }
      });
    }
    expect(checked).toBeGreaterThan(5);
  });
});

test("the closest one catches it, but nobody who lies on the ground", () => {
  let caught = 0;
  for (let seed = 1; seed < 12; seed++) {
    const { states } = playIdle(seed);
    states.forEach(({ details, pawns }, step) => {
      for (const { taken, x, z, kind, landsAt } of details.drops) {
        if (taken?.step !== step) continue;
        caught++;
        expect(isJunk(kind)).toBe(false);
        expect(step).toBeGreaterThanOrEqual(landsAt);
        const distances = pawns.map((pawn) =>
          findFlatSteps(pawn) > 0
            ? Infinity
            : Math.hypot(pawn.x - x, pawn.z - z),
        );
        expect(distances[taken.by]).toBe(Math.min(...distances));
        expect(distances[taken.by]).toBeLessThan(bulkyWaste.grabDistance);
      }
    });
  }
  expect(caught).toBeGreaterThan(10);
});

test.each([2, 3, 4, 5, 6])("a round with %i ends in time", (figureCount) => {
  const pawns = createBulkyWastePawns(figureCount);
  expect(pawns).toHaveLength(figureCount);
  pawns.forEach((pawn, position) => {
    for (const other of pawns.slice(position + 1)) {
      const distance = Math.hypot(pawn.x - other.x, pawn.z - other.z);
      expect(distance).toBeGreaterThan(2 * bodyRadius);
    }
  });
  const { rules, states } = playIdle(3, figureCount);
  expect(states.length - 1).toBeLessThanOrEqual(bulkyWaste.lastStep);
  expect(states.length).toBeGreaterThan(25 * stepsPerSecond);
  expect(rules.rank().flat().toSorted()).toEqual([...pawns.keys()]);
  // The wardrobe leaves enough for everybody to fight about.
  const loose = states.map(({ details }) => details.loose.length);
  expect(Math.max(...loose)).toBeGreaterThanOrEqual(2 * figureCount - 2);
});
