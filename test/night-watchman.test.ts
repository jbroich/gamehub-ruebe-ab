import { describe, expect, test } from "vitest";
import {
  createNightWalk,
  createNightWatchmanRules,
  findAngle,
  findBeam,
  isLit,
  type NightWatchmanDetails,
  nightWatchman,
  watchAt,
  type WatchEvent,
} from "../src/shared/minigames/night-watchman.ts";
import {
  bodyRadius,
  createPawn,
  idle,
  type Input,
  type Pawn,
  stepsPerSecond,
} from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { badConnection, type Conditions, World } from "./network.ts";

const range = (count: number) =>
  Array.from({ length: count }, (_, index) => index);

type Steer = (pawn: Pawn, position: number, step: number) => Partial<Input>;
const freeze: Steer = () => idle;

/** Plays with pawns that a test can put wherever it wants. */
function startNight({ seed = 1, figureCount = 2 } = {}) {
  const rules = createNightWatchmanRules({
    figureCount,
    random: createRandom(seed * 104_729),
  });
  let pawns = rules.pawns;
  let step = 0;
  const night = {
    rules,
    now: () => step,
    pawns: () => pawns,
    details: () => rules.details,
    state: () => watchAt(rules.details.watch, step).state,
    put(position: number, x: number, z: number) {
      pawns = pawns.map((pawn, index) =>
        index === position ? { ...createPawn(x, z), facingX: 1 } : pawn,
      );
    },
    pass(count = 1, steer: Steer = freeze) {
      for (; count > 0; count--) {
        step++;
        const inputs = pawns.map((pawn, position) => ({
          ...idle,
          ...steer(pawn, position, step),
        }));
        pawns = rules.step(pawns, inputs, step);
      }
    },
    passUntil(isReached: () => boolean, steer: Steer = freeze) {
      while (!isReached()) {
        if (step > nightWatchman.duration) throw new Error("Never happens");
        night.pass(1, steer);
      }
      return step;
    },
  };
  return night;
}

/** A place in the middle of the light, with nothing in the way. */
function findLitPlace({ watch, cover }: NightWatchmanDetails, step: number) {
  const beam = findBeam(watch, step) ?? 0;
  for (let distance = 6; distance > 1.5; distance -= 0.25) {
    const place = {
      x: nightWatchman.chair.x - Math.cos(beam) * distance,
      z: nightWatchman.chair.z + Math.sin(beam) * distance,
    };
    if (isLit(place, beam, cover)) return place;
  }
  throw new Error("There is nothing but cover");
}

const isTorchOn = (night: ReturnType<typeof startNight>) => () =>
  findBeam(night.details().watch, night.now()) !== undefined;
const walkAhead: Steer = (_, position) => (position === 0 ? { x: 1 } : {});

describe("the watchman", () => {
  test("never lets anybody know what he does next", () => {
    for (const seed of range(12)) {
      const night = startNight({ seed });
      while (!night.rules.isOver) {
        night.pass(1, (_, position, step) => ({
          x: 1,
          jump: position === 0 && step % 200 < 60,
        }));
        const { watch, news, ...rest } = night.details();
        // Whatever is in here gets to every page. There must not be more.
        expect(Object.keys(rest).toSorted()).toEqual([
          "cover",
          "dropped",
          "lanes",
          "thieves",
        ]);
        for (const { step } of [...watch, ...news]) {
          expect(step).toBeLessThanOrEqual(night.now());
        }
      }
    }
  });

  test("always stirs before his torch goes on, and long enough to stop", () => {
    const waits: number[] = [];
    let falseAlarms = 0;
    for (const seed of range(30)) {
      const night = startNight({ seed });
      let before: WatchEvent["state"] = "ASLEEP";
      let stirredAt = 0;
      while (!night.rules.isOver) {
        night.pass();
        const state = night.state();
        if (state === before) continue;
        if (state === "STIRRING") {
          expect(before).toBe("ASLEEP");
          stirredAt = night.now();
        }
        if (state === "WATCHING") {
          expect(before).toBe("STIRRING");
          expect(isTorchOn(night)()).toBe(false);
          // The night may be over before he has turned around.
          const { duration, turnAround } = nightWatchman;
          if (night.now() + turnAround > duration) break;
          night.passUntil(isTorchOn(night));
          waits.push(night.now() - stirredAt);
        }
        if (state === "ASLEEP" && before === "STIRRING") falseAlarms++;
        before = state;
      }
    }
    // Nobody makes any noise, so there is more than half a second to stop.
    expect(Math.min(...waits)).toBeGreaterThan(0.6 * stepsPerSecond);
    expect(new Set(waits).size).toBeGreaterThan(8);
    expect(falseAlarms / (falseAlarms + waits.length)).toBeGreaterThan(0.15);
    expect(falseAlarms / (falseAlarms + waits.length)).toBeLessThan(0.45);
  });

  test("wakes up earlier the more noise there is, and shows it before", () => {
    const run: Steer = (_, position, step) =>
      position === 0 ? { x: step % 40 < 20 ? 1 : -1, jump: true } : {};
    const sneak: Steer = (pawn, position, step) => ({
      ...run(pawn, position, step),
      jump: false,
    });
    const measure = (steer: Steer) =>
      range(20).map((seed) => {
        const night = startNight({ seed });
        const levels = new Set<number>();
        const steps = night.passUntil(() => {
          const event = watchAt(night.details().watch, night.now());
          if (event.state === "ASLEEP") levels.add(event.unrest);
          return event.state === "STIRRING";
        }, steer);
        return { steps, levels };
      });
    const average = (nights: { steps: number }[]) =>
      nights.reduce((sum, { steps }) => sum + steps, 0) / nights.length;
    const [loud, quiet, silent] = [run, sneak, freeze].map(measure);
    expect(average(quiet ?? [])).toBe(average(silent ?? []));
    expect(average(loud ?? [])).toBeLessThan(average(quiet ?? []) * 0.6);
    for (const { levels } of loud ?? []) expect(levels.size).toBe(3);
    for (const { levels } of quiet ?? []) expect(levels.size).toBe(1);
  });

  test("turns to whoever moves outside of his light", () => {
    let turns = 0;
    for (const seed of range(30)) {
      const night = startNight({ seed });
      night.passUntil(isTorchOn(night));
      const { watch, cover } = night.details();
      const beam = findBeam(watch, night.now()) ?? 0;
      const mover = [-3.6, -2, -0.8]
        .map((x) => ({ x, z: beam > 0 ? -2.6 : 2.6 }))
        .find((place) => isLit(place, findAngle(place), cover));
      if (!mover) continue;
      const goal = findAngle(mover);
      if (Math.abs(goal - beam) < 0.3) continue;
      night.put(0, mover.x, mover.z);
      night.pass(8, walkAhead);
      const after = findBeam(night.details().watch, night.now()) ?? beam;
      expect(Math.abs(after - goal)).toBeLessThan(Math.abs(beam - goal) - 0.15);
      turns++;
    }
    expect(turns).toBeGreaterThan(5);
  });
});

test("everybody gets past a crate on both sides", () => {
  const { halfDepth } = nightWatchman;
  // Whatever is in the way decides, and the picture must not promise more.
  for (const seed of range(12)) {
    for (const crate of startNight({ seed }).details().cover) {
      for (const side of [-1, 1]) {
        const edge = crate.z + side * crate.halfDepth;
        const room = halfDepth - side * edge;
        expect(room).toBeGreaterThan(2 * bodyRadius + 0.4);
      }
    }
  }
});

describe("somebody in the light", () => {
  test("is caught while moving, loses the loot and runs back", () => {
    const night = startNight({ seed: 3 });
    const { box, startX } = nightWatchman;
    night.put(0, box.x - 1.3, 0);
    night.pass();
    expect(night.details().thieves[0]?.hasLoot).toBe(true);
    night.passUntil(isTorchOn(night));
    const place = findLitPlace(night.details(), night.now());
    night.put(0, place.x, place.z);
    night.pass(nightWatchman.exposure + 5, walkAhead);
    const [thief] = night.details().thieves;
    expect(thief).toMatchObject({ hasLoot: false, bags: 0, catches: 1 });
    expect(night.details().dropped).toHaveLength(1);
    expect(night.details().news.at(-1)).toMatchObject({
      kind: "CAUGHT",
      position: 0,
      hadLoot: true,
    });
    // Whatever keys are down, there is only one direction now.
    night.passUntil(() => (night.pawns()[0]?.x ?? 0) <= startX, walkAhead);
    expect(night.now()).toBeLessThan(nightWatchman.duration);
    // And no way out of it for a moment.
    night.pass(20, walkAhead);
    expect(night.pawns()[0]?.x).toBeLessThan(startX + 0.1);
  });

  test("is safe while standing still", () => {
    for (const seed of range(20)) {
      const night = startNight({ seed });
      night.passUntil(isTorchOn(night));
      const place = findLitPlace(night.details(), night.now());
      night.put(0, place.x, place.z);
      night.passUntil(() => night.state() === "ASLEEP");
      expect(night.details().thieves[0]?.catches).toBe(0);
    }
  });

  test("gets away if a crate is in between", () => {
    const { chair, widestAngle } = nightWatchman;
    let hidden = 0;
    for (const seed of range(6)) {
      const { cover } = startNight({ seed }).details();
      for (const crate of cover) {
        const angle = findAngle(crate);
        if (Math.abs(angle) > widestAngle) continue;
        const reach = Math.hypot(crate.x - chair.x, crate.z - chair.z);
        const at = (distance: number) => ({
          x: chair.x - Math.cos(angle) * distance,
          z: chair.z + Math.sin(angle) * distance,
        });
        expect(isLit(at(reach + 1.4), angle, cover)).toBe(false);
        expect(isLit(at(reach + 1.4), angle, [])).toBe(true);
        hidden++;
      }
    }
    expect(hidden).toBeGreaterThan(5);
  });

  test("is also caught if somebody else shoved them there", () => {
    const { chair, beamHalfAngle, halfDepth } = nightWatchman;
    const catches = { victims: 0, shovers: 0, tries: 0 };
    for (const seed of range(150)) {
      const night = startNight({ seed });
      night.passUntil(isTorchOn(night));
      const { watch, cover } = night.details();
      const beam = findBeam(watch, night.now()) ?? 0;
      const side = beam > 0 ? -1 : 1;
      const distance = 3 + (seed % 4) * 0.8;
      // Both stand in the dark, one behind the other, right next to the light.
      const [victim, shover] = [0.25, 1.55].map((beside) => {
        const angle = beam + side * (beamHalfAngle + beside / distance);
        const [x, z] = [Math.cos(angle) * distance, Math.sin(angle) * distance];
        return { x: chair.x - x, z: chair.z + z };
      }) as [Pawn, Pawn];
      const isBlocked = [victim, shover].some(
        ({ x, z }) =>
          Math.abs(z) > halfDepth - 0.5 ||
          cover.some(
            (crate) =>
              Math.abs(x - crate.x) < 1.2 && Math.abs(z - crate.z) < 1.2,
          ),
      );
      if (isBlocked) continue;
      night.put(0, victim.x, victim.z);
      night.put(1, shover.x, shover.z);
      night.pass(1, (_, position) =>
        position === 1 ? { z: -side, shove: true } : {},
      );
      night.pass(12);
      const [first, second] = night.details().thieves;
      catches.tries++;
      catches.victims += first?.catches ?? 0;
      catches.shovers += second?.catches ?? 0;
    }
    expect(catches.tries).toBeGreaterThan(10);
    expect(catches.victims).toBeGreaterThan(catches.tries * 0.7);
    expect(catches.shovers).toBeLessThan(catches.tries * 0.2);
  });

  test("runs back from everywhere, over crates and past the watchman", () => {
    const { halfWidth, halfDepth, startX } = nightWatchman;
    for (const seed of range(5)) {
      const { cover } = startNight({ seed }).details();
      const thieves = [{ bags: 0, hasLoot: false, catches: 1, caughtAt: 0 }];
      const walk = createNightWalk(() => ({ cover, thieves }));
      for (let x = startX + 0.5; x < halfWidth; x += 0.7) {
        for (let z = -halfDepth + 0.6; z < halfDepth; z += 0.45) {
          let pawns = [createPawn(x, z)];
          for (let step = 1; step <= 4 * stepsPerSecond; step++) {
            pawns = walk(pawns, [idle], step);
          }
          expect(pawns[0]?.x, `from ${x}, ${z}`).toBeLessThanOrEqual(
            startX + 0.01,
          );
        }
      }
    }
  });
});

describe("loot", () => {
  test("only counts once it is outside", () => {
    const night = startNight({ seed: 2 });
    const { box, exitX } = nightWatchman;
    night.put(0, box.x - 1.3, 0);
    night.pass();
    expect(night.details().thieves[0]).toMatchObject({
      hasLoot: true,
      bags: 0,
    });
    night.put(0, exitX + 0.1, 0);
    night.pass();
    expect(night.details().thieves[0]?.bags).toBe(0);
    night.put(0, exitX, 0);
    night.pass();
    expect(night.details().thieves[0]).toMatchObject({
      hasLoot: false,
      bags: 1,
    });
  });

  test("on the floor belongs to whoever is closest", () => {
    const night = startNight({ seed: 3, figureCount: 3 });
    night.put(0, nightWatchman.box.x - 1.3, 0);
    night.pass();
    night.passUntil(isTorchOn(night));
    const place = findLitPlace(night.details(), night.now());
    night.put(0, place.x, place.z);
    night.pass(nightWatchman.exposure + 4, walkAhead);
    const [loot] = night.details().dropped;
    if (!loot) throw new Error("Nobody dropped anything");
    night.passUntil(() => night.state() === "ASLEEP");
    night.put(1, loot.x + 0.7, loot.z);
    night.put(2, loot.x - 0.4, loot.z);
    night.pass();
    const { thieves, dropped } = night.details();
    expect(thieves.map(({ hasLoot }) => hasLoot)).toEqual([false, false, true]);
    expect(dropped).toEqual([]);
  });

  test("decides who wins, and the way decides between equals", () => {
    const night = startNight({ seed: 2, figureCount: 4 });
    const { box, exitX, duration } = nightWatchman;
    night.put(0, box.x - 1.3, 0);
    night.pass();
    night.put(0, exitX, 0);
    night.pass();
    night.put(3, box.x - 1.3, 0);
    night.pass();
    night.put(3, 0.5, 0.2);
    night.put(2, 0.4, -0.9);
    expect(night.rules.isOver).toBe(false);
    night.pass(duration - night.now());
    expect(night.rules.isOver).toBe(true);
    expect(night.rules.rank()).toEqual([[0], [3], [2], [1]]);
  });
});

test.each([2, 3, 4, 5, 6])("%i figures start equally far away", (count) => {
  const { pawns, details } = createNightWatchmanRules({
    figureCount: count,
    random: createRandom(count),
  });
  expect(pawns).toHaveLength(count);
  expect(new Set(pawns.map(({ x }) => x)).size).toBe(1);
  const depths = pawns.map(({ z }) => z).toSorted((one, other) => one - other);
  for (const [index, z] of depths.entries()) {
    const before = depths[index - 1] ?? -Infinity;
    expect(z - before).toBeGreaterThanOrEqual(1);
  }
  expect(details.thieves).toHaveLength(count);
});

describe("with a slow connection", () => {
  const goodConnection: Conditions = {
    delayMs: 8,
    jitterMs: 3,
    slowShare: 0,
    slowMs: 0,
  };

  /**
   * Two people who sneak on until they have seen him stir for this long. They
   * only know what their page shows, and their inputs travel as in reality.
   */
  function countCatches(seed: number, reactionMs: number) {
    const rules = createNightWatchmanRules({
      figureCount: 2,
      random: createRandom(seed * 7919),
    });
    // In the middle of the hall, where nothing hides them.
    const starts = [
      { x: -1.6, z: 0.62 },
      { x: -1.6, z: -0.62 },
    ];
    const cover: NightWatchmanDetails["cover"] = [];
    const readDetails = () => ({ ...rules.details, cover });
    const world = new World({
      starts,
      arena: {
        server: (pawns, inputs, step) => rules.step(pawns, inputs, step),
        page: () => createNightWalk(readDetails),
      },
      conditions: [goodConnection, badConnection],
      seed,
    });
    const stirredAt = [Infinity, Infinity];
    world.onFrame = (player) => {
      const { others = 0 } = world.pages[player]?.mirror.visibleSteps ?? {};
      const { state } = watchAt(rules.details.watch, others);
      const known = stirredAt[player] ?? Infinity;
      if (state === "ASLEEP") stirredAt[player] = Infinity;
      else if (known === Infinity) stirredAt[player] = world.now;
    };
    world.readInput = (player, now) => {
      const hasStopped = now >= (stirredAt[player] ?? Infinity) + reactionMs;
      // On the spot, so that they stay where he can see them.
      const side = Math.floor(now / 300) % 2 ? 1 : -1;
      return { ...idle, x: hasStopped ? 0 : side };
    };
    world.run(25_000);
    return rules.details.thieves.map(({ catches }) => catches);
  }

  const sum = (counts: readonly (readonly number[])[]) =>
    [0, 1].map((player) =>
      counts.reduce((total, one) => total + (one[player] ?? 0), 0),
    ) as [number, number];

  test("whoever stops in time is never caught", () => {
    const counts = range(8).map((seed) => countCatches(seed, 280));
    expect(sum(counts)).toEqual([0, 0]);
  });

  test("whoever stops too late is caught just as often", () => {
    const [fast, slow] = sum(range(24).map((seed) => countCatches(seed, 900)));
    expect(fast).toBeGreaterThan(20);
    expect(slow / fast).toBeGreaterThan(0.7);
    expect(slow / fast).toBeLessThan(1.4);
  });
});
