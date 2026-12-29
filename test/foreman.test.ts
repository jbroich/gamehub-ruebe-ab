import { describe, expect, test } from "vitest";
import {
  createForemanPawns,
  createForemanRules,
  endX,
  findDropX,
  findLane,
  findLaneZ,
  foreman,
  type ForemanDetails,
  frontX,
  refillStepsOf,
  Shift,
  shiftSteps,
} from "../src/shared/minigames/foreman.ts";
import { packPawn, unpackPawn } from "../src/shared/messages.ts";
import {
  bodyRadius,
  hasFallen,
  idle,
  stepsPerSecond,
  walkSpeed,
  type Input,
  type Pawn,
} from "../src/shared/movement.ts";
import { countSmallerTeam } from "../src/shared/minigames/teams.ts";
import { badConnection, createWanderers, World } from "./network.ts";

/** Many whole shifts take a while on a busy computer. */
const figureCounts = [4, 6];
const run: Input = { ...idle, x: 1 };
const light: Input = { ...idle, jump: true };
const heavy: Input = { ...idle, shove: true };
const landing = foreman.dangleSteps + foreman.fallSteps;

/** Plays a shift step by step. */
function startShift(figureCount = 4) {
  const rules = createForemanRules({ figureCount });
  const leaderCount = countSmallerTeam(figureCount);
  let pawns = rules.pawns;
  let step = 0;
  return {
    rules,
    shift: rules.shift,
    leaderCount,
    pawns: () => pawns,
    step: () => step,
    pass(
      count: number,
      inputAt: (position: number, pawn: Pawn, step: number) => Input,
    ) {
      for (; count > 0; count--) {
        step++;
        const inputs = pawns.map((pawn, position) =>
          inputAt(position, pawn, step),
        );
        pawns = rules.step(pawns, inputs, step);
      }
    },
  };
}

const dropsOf = (shift: Shift) => shift.news.drops;

describe("the shift", () => {
  test.each(figureCounts)("has cabins above and a crew below (%i)", (count) => {
    const { rules, leaderCount } = startShift(count);
    expect(leaderCount).toBe(count === 6 ? 2 : 1);
    rules.pawns.forEach((pawn, position) => {
      if (position < leaderCount) {
        expect(pawn.y).toBe(foreman.cabinHeight);
        expect(pawn.x).toBe(findDropX(position));
        // Pages push pawns apart that are too close, even above each other.
        expect(pawn.x - frontX).toBeGreaterThan(2 * bodyRadius);
      } else {
        expect(pawn.y).toBe(0);
        expect(pawn.x).toBe(foreman.startX);
      }
    });
    const places = rules.pawns.slice(leaderCount).map(({ z }) => z);
    places.forEach((z, index) => {
      const next = places[index + 1] ?? Infinity;
      expect(next - z).toBeGreaterThanOrEqual(2 * bodyRadius);
    });
  });

  test("only knows teams of these sizes", () => {
    expect(() => new Shift(7)).toThrow(RangeError);
  });

  test("ends after its time, and whoever is still there has won", () => {
    for (const figureCount of figureCounts) {
      const { rules, pass, leaderCount } = startShift(figureCount);
      const works = (position: number) =>
        position === figureCount - 1 ? run : idle;
      pass(shiftSteps - 1, works);
      expect(rules.isOver).toBe(false);
      pass(1, works);
      expect(rules.isOver).toBe(true);
      const everybody = Array.from({ length: figureCount }, (_, i) => i);
      // The whole crew wins, also those who are in the container.
      expect(rules.rank()).toEqual([
        everybody.slice(leaderCount),
        everybody.slice(0, leaderCount),
      ]);
      expect(rules.shift.speedAt(shiftSteps + 1)).toBe(0);
    }
  });

  test("ends early if nobody is left, and the belt runs out", () => {
    const { rules, pass, step, pawns } = startShift(4);
    while (!rules.isOver) pass(1, () => idle);
    // Enough time to find the right key.
    expect(step()).toBeGreaterThan(1.3 * stepsPerSecond);
    expect(step()).toBeLessThan(4 * stepsPerSecond);
    expect(rules.rank()).toEqual([[0], [1, 2, 3]]);
    expect(rules.details).toMatchObject({
      stopsAt: step() + foreman.runOutSteps,
    });
    expect(pawns().slice(1).every(hasFallen)).toBe(true);
    expect(hasFallen(pawns()[0] as Pawn)).toBe(false);
  });

  test("the belt never gets as fast as somebody who runs", () => {
    const { shift, pass, pawns } = startShift(6);
    expect(shift.speedAt(shiftSteps)).toBeGreaterThan(4.6);
    for (let step = 1; step <= shiftSteps; step++) {
      expect(shift.speedAt(step)).toBeLessThan(walkSpeed - 0.1);
    }
    // Without anything in the way, everybody is still at the front.
    pass(shiftSteps, (position) => (position < 2 ? idle : run));
    for (const pawn of pawns().slice(2)) expect(pawn.x).toBe(frontX);
  });
});

describe("a cabin", () => {
  test("only moves across the belt, and never leaves it", () => {
    const { pass, pawns } = startShift(6);
    const wander = (position: number): Input =>
      position < 2 ? { ...idle, x: 1, z: position === 0 ? -1 : 1 } : run;
    pass(60, wander);
    const [first, second] = pawns() as [Pawn, Pawn];
    expect(first).toMatchObject({ x: findDropX(0), y: foreman.cabinHeight });
    expect(second).toMatchObject({ x: findDropX(1), y: foreman.cabinHeight });
    expect(first.z).toBeCloseTo(findLaneZ(0));
    expect(second.z).toBeCloseTo(findLaneZ(foreman.laneCount - 1));
  });

  test("both reach every lane, because each has its own rail", () => {
    const { pass, pawns } = startShift(6);
    pass(60, (position) => (position < 2 ? { ...idle, z: 1 } : run));
    const lanes = pawns().slice(0, 2).map(findLane);
    expect(lanes).toEqual([foreman.laneCount - 1, foreman.laneCount - 1]);
  });

  test("drops something that falls and then moves along with the belt", () => {
    const { shift, pass, pawns } = startShift();
    pass(1, (position) => (position === 0 ? light : run));
    const lane = findLane(pawns()[0] as Pawn);
    expect(dropsOf(shift)).toEqual([
      { id: 0, kind: "CRATE", cabin: 0, lane, step: 1 },
    ]);
    const lookAt = (step: number) => shift.thingsAt(step)[0];
    expect(lookAt(1 + foreman.dangleSteps)?.y).toBeGreaterThan(1.4);
    expect(lookAt(landing)?.y).toBeGreaterThan(0);
    expect(lookAt(1 + landing)).toMatchObject({ x: findDropX(0), y: 0 });
    const later = lookAt(1 + landing + 30);
    const moved =
      shift.distanceAt(31 + landing) - shift.distanceAt(1 + landing);
    expect(later?.x).toBeCloseTo(findDropX(0) - moved, 2);
  });

  test("runs out of things, and gets new ones", () => {
    const { shift, pass, step } = startShift();
    expect(shift.storeAt(0, 0)).toBe(foreman.firstStore);
    // Changes the lane all the time, so that there is always room.
    const hurry = (position: number, { z }: Pawn, now: number): Input => {
      if (position > 0) return run;
      const side = Math.floor(now / 12) % 2 ? 1 : -1;
      return { ...light, z: Math.sign(side * 2.2 - z) };
    };
    pass(150, hurry);
    const count = dropsOf(shift).at(-1)?.id ?? 0;
    // Not more than it had, plus what arrived in the meantime.
    expect(count).toBeGreaterThan(6);
    const refillSteps = refillStepsOf[4] ?? 0;
    expect(count).toBeLessThan(foreman.firstStore + 150 / refillSteps);
    // Whoever always drops something heavy soon has to wait.
    shift.drop(0, 0, true, step());
    expect(shift.storeAt(0, step())).toBeLessThan(
      foreman.mostStore - foreman.prices.heavy + 1,
    );
    pass(150, (position) => (position === 0 ? idle : run));
    expect(shift.storeAt(0, step())).toBe(foreman.mostStore);
  });

  test("pays more for something heavy, and every third light one rolls", () => {
    const { shift, pass, step } = startShift();
    pass(1, (position) => (position === 0 ? heavy : run));
    expect(dropsOf(shift).at(-1)?.kind).toBe("FRIDGE");
    const left = foreman.firstStore - foreman.prices.heavy;
    expect(shift.storeAt(0, step())).toBeCloseTo(left, 0);
    const kinds: string[] = [];
    for (let count = 0; count < 6; count++) {
      pass(70, (position) => (position === 0 ? idle : run));
      pass(1, (position) => (position === 0 ? light : run));
      kinds.push(dropsOf(shift).at(-1)?.kind ?? "");
    }
    const round = ["CRATE", "CRATE", "BARREL"];
    expect(kinds).toEqual([...round, ...round]);
  });

  test("drops nothing after the shift", () => {
    const { shift, rules, pass } = startShift();
    pass(shiftSteps, (position) => (position === 0 ? idle : run));
    const { length } = dropsOf(shift);
    expect(rules.isOver).toBe(true);
    pass(5, () => light);
    expect(dropsOf(shift)).toHaveLength(length);
  });
});

describe("no wall", () => {
  test("two fridges side by side are enough", () => {
    const shift = new Shift(6);
    const step = 200;
    const canDrop = (lane: number) => shift.canDrop(1, lane, true, step + 100);
    expect(canDrop(0)).toBe(true);
    // At the same time as the second cabin, right where its rail is.
    shift.drop(1, 0, true, step + 95);
    shift.drop(1, 2, true, step + 97);
    shift.update({
      figureCount: 6,
      ...shift.news,
      stores: shift.news.stores.map(() => ({ count: 5, since: 0 })),
    });
    expect(canDrop(1)).toBe(false);
    expect(canDrop(3)).toBe(false);
    // Whoever is patient gets another chance.
    expect(shift.canDrop(1, 1, true, step + 160)).toBe(true);
    // And a crate is nothing nobody could jump over.
    expect(shift.canDrop(1, 3, false, step + 100)).toBe(true);
    // But it must not take away the last way around a fridge.
    expect(shift.canDrop(1, 1, false, step + 100)).toBe(false);
  });

  test("nobody is trapped between the rail and two fridges", () => {
    const shift = new Shift(6);
    const canDrop = (lane: number) => shift.canDrop(1, lane, true, 200);
    shift.drop(1, 0, true, 195);
    shift.update({
      figureCount: 6,
      ...shift.news,
      stores: shift.news.stores.map(() => ({ count: 5, since: 0 })),
    });
    expect(canDrop(1)).toBe(false);
    expect(canDrop(2)).toBe(true);
    // Not even if both cabins let go of them at the same moment.
    const other = { cabin: 0, lane: 3, kind: "FRIDGE" } as const;
    expect(shift.canDrop(1, 2, true, 400, [other])).toBe(false);
    expect(shift.canDrop(1, 1, true, 400, [other])).toBe(true);
  });

  /** Presses everything at random, as nastily as the keys allow. */
  function playNasty(seed: number, figureCount: number) {
    const game = startShift(figureCount);
    const readInput = createWanderers(seed, {
      shoveShare: 0.5,
      jumpShare: 0.8,
    });
    const look = (visit: (shift: Shift, step: number) => void) => {
      for (let step = 1; step < shiftSteps; step++) {
        game.pass(1, (position) =>
          position < game.leaderCount ? readInput(position, step * 33) : run,
        );
        visit(game.shift, game.step());
      }
    };
    return look;
  }

  test.each(figureCounts)("is too high to jump over (%i)", (figureCount) => {
    let most = 0;
    for (let seed = 0; seed < 12; seed++) {
      playNasty(
        seed,
        figureCount,
      )((shift, step) => {
        const fridges = shift
          .thingsAt(step)
          .filter(({ kind, y }) => kind === "FRIDGE" && y === 0);
        for (const { x } of fridges) {
          const row = fridges.filter(
            (other) => Math.abs(other.x - x) < 2 * bodyRadius + 1.1,
          );
          most = Math.max(most, new Set(row.map(({ z }) => z)).size);
        }
      });
    }
    const { laneCount, fewestOpenLanes } = foreman;
    expect(most).toBeGreaterThan(0);
    expect(most).toBeLessThanOrEqual(laneCount - fewestOpenLanes);
  });

  test("nothing ever lies inside of something else", () => {
    for (let seed = 0; seed < 12; seed++) {
      playNasty(
        seed,
        6,
      )((shift, step) => {
        const things = shift.thingsAt(step).filter(({ y }) => y === 0);
        for (const [index, thing] of things.entries()) {
          for (const other of things.slice(index + 1)) {
            if (other.z !== thing.z) continue;
            const distance = Math.abs(other.x - thing.x);
            const least = other.halfWidth + thing.halfWidth;
            expect(distance).toBeGreaterThan(least - 0.01);
          }
        }
      });
    }
  });

  test("nothing on the belt ever jumps to another place", () => {
    for (let seed = 0; seed < 12; seed++) {
      const before = new Map<number, { x: number; y: number }>();
      playNasty(
        seed,
        6,
      )((shift, step) => {
        for (const { id, x, y } of shift.thingsAt(step)) {
          const last = before.get(id);
          before.set(id, { x, y });
          if (!last || last.y > 0) continue;
          expect(last.x - x).toBeGreaterThanOrEqual(0);
          expect(last.x - x).toBeLessThan(0.3);
        }
      });
    }
  });

  test("whatever is dropped is announced a second before it matters", () => {
    for (let step = 1; step < shiftSteps - 60; step += 30) {
      const shift = new Shift(4);
      for (const isHeavy of [false, true]) {
        shift.drop(0, 1, isHeavy, step);
        const thing = () => shift.thingsAt(now).at(-1);
        let now = step;
        // Whoever runs at the front cannot be any closer.
        while (
          (thing()?.x ?? 0) - (thing()?.halfWidth ?? 0) >
          frontX + bodyRadius
        ) {
          now++;
        }
        expect(now - step).toBeGreaterThan(stepsPerSecond);
      }
    }
  });
});

describe("the crew", () => {
  test("is carried off by a crate, but may jump onto it", () => {
    const meet = (react: (pawn: Pawn, gap: number) => Input) => {
      const { shift, pass, pawns } = startShift();
      const lane = findLane(pawns()[2] as Pawn);
      const z = findLaneZ(lane);
      let highest = 0;
      let lowest = Infinity;
      for (let step = 0; step < 130; step++) {
        const [thing] = shift.thingsAt(step + 1).filter(({ y }) => y === 0);
        pass(1, (position, pawn) => {
          if (position === 0) {
            const missing = z - pawn.z;
            const way = Math.abs(missing) < 0.2 ? 0 : Math.sign(missing);
            return { ...idle, z: way, jump: step === 30 };
          }
          if (position !== 2) return run;
          const gap = thing ? thing.x - thing.halfWidth - pawn.x : Infinity;
          const back = z - pawn.z;
          const input = react(pawn, gap - bodyRadius);
          return { ...input, z: Math.abs(back) < 0.1 ? 0 : Math.sign(back) };
        });
        const pawn = pawns()[2] as Pawn;
        if (pawn.velocityY === 0) highest = Math.max(highest, pawn.y);
        if (step > 60) lowest = Math.min(lowest, pawn.x);
      }
      return { highest, lowest };
    };
    const blocked = meet(() => run);
    const jumped = meet(({ velocityX }, gap) => ({
      ...run,
      jump: gap > 0 && gap < velocityX * 0.25,
    }));
    expect(blocked.highest).toBe(0);
    expect(jumped.highest).toBeGreaterThanOrEqual(foreman.barrel.height);
    expect(jumped.lowest).toBeGreaterThan(blocked.lowest + 0.8);
  });

  test("bounces off whatever it runs into, but only once", () => {
    const { rules, shift } = startShift();
    shift.drop(0, 1, true, 1);
    let pawns = rules.pawns.map((pawn) => ({ ...pawn, z: findLaneZ(1) }));
    const trips: number[] = [];
    // Pushes against the fridge as long as there is one.
    for (let step = 1; step < 200; step++) {
      const { staggerSteps } = pawns[2] as Pawn;
      pawns = shift.move(pawns, [idle, idle, run, idle], step);
      const now = (pawns[2] as Pawn).staggerSteps;
      if (now > staggerSteps) trips.push(now);
    }
    expect(pawns[2] && hasFallen(pawns[2])).toBe(true);
    expect(trips).toHaveLength(1);
    expect(trips[0]).toBeGreaterThan(12);
    expect(trips[0]).toBeLessThan(foreman.tripStepsPerSpeed * walkSpeed);
  });

  test("gets past each other, so that nobody sweeps a friend away", () => {
    const { rules, shift } = startShift();
    const pawns = rules.pawns.map((pawn, position) => {
      if (position === 1) return { ...pawn, x: 0, z: 0 };
      return position === 2 ? { ...pawn, x: 1.3, z: 0 } : pawn;
    });
    let moved: Pawn[] = pawns;
    // The one in front has given up, and the one behind only runs.
    for (let step = 1; step < 40; step++) {
      moved = shift.move(moved, [idle, run, idle, run], step);
    }
    expect(moved[1]?.x).toBeGreaterThan(1.5);
    expect(moved[2]?.x).toBeLessThan(-1);
  });

  test("can shove somebody forward", () => {
    const { rules, shift } = startShift();
    const pawns = rules.pawns.map((pawn, position) => {
      if (position === 1) return { ...pawn, x: 0, z: 0 };
      return position === 2 ? { ...pawn, x: 1.3, z: 0 } : pawn;
    });
    const [, , before] = pawns as [Pawn, Pawn, Pawn];
    let moved: Pawn[] = shift.move(pawns, [idle, { ...run, shove: true }], 1);
    for (let step = 2; step < 12; step++) moved = shift.move(moved, [], step);
    expect(moved[2]?.x).toBeGreaterThan(before.x + 0.5);
    // The cabin is far above all that.
    expect(moved[0]?.staggerSteps).toBe(0);
  });

  test("knows who shoved it, although the leaders come first", () => {
    const { shift } = createForemanRules({ figureCount: 6 });
    const pawns = createForemanPawns(6);
    const [one, other] = [pawns[2], pawns[3]] as [Pawn, Pawn];
    pawns[3] = { ...other, x: one.x + 1.1, z: one.z };
    const inputs = pawns.map((_, position) => ({
      ...idle,
      shove: position === 2,
    }));
    expect(shift.move(pawns, inputs, 1)[3]).toMatchObject({ shovedBy: 2 });
  });

  test("falls off at the end, and nowhere else", () => {
    const { pass, pawns } = startShift();
    const ways: Input[] = [idle, { ...idle, z: 1 }, { ...run, z: -1 }, idle];
    pass(45, (position) => ways[position] ?? idle);
    for (const pawn of pawns().slice(1)) {
      if (hasFallen(pawn)) expect(pawn.x).toBeLessThanOrEqual(endX);
      else expect(pawn.x).toBeGreaterThan(endX);
    }
  });
});

test.each(figureCounts)("both sides come to the same result (%i)", (count) => {
  const { rules, leaderCount } = startShift(count);
  const page = new Shift(count);
  const readInput = createWanderers(3, { shoveShare: 0.3, jumpShare: 0.4 });
  let here = rules.pawns;
  let there: readonly Pawn[] = rules.pawns;
  for (let step = 1; step <= shiftSteps + 60; step++) {
    const inputs = here.map((_, player) => {
      const input = readInput(player, step * 33);
      return player < leaderCount ? input : { ...input, x: 1 };
    });
    // Everything a page knows is what the server told it before this step.
    const text = JSON.stringify(rules.details);
    page.update(JSON.parse(text) as ForemanDetails);
    here = rules.step(here, inputs, step);
    const moved = page.move(there, inputs, step);
    const packed = JSON.stringify(moved.map(packPawn));
    there = (JSON.parse(packed) as ReturnType<typeof packPawn>[]).map(
      unpackPawn,
    );
    expect(there).toEqual(here);
  }
  // The page only has to know what is still there.
  expect(rules.shift.news.drops.length).toBeLessThan(30);
});

test("with 100 ms delay, nobody notices that things arrive late", () => {
  const { rules } = startShift(4);
  const shifts = rules.pawns.map(() => new Shift(4));
  const world = new World({
    starts: rules.pawns.map(({ x, z }) => ({ x, z })),
    arena: {
      server: rules.step,
      page: (player) => (shifts[player] as Shift).move,
    },
    conditions: badConnection,
  });
  const readBoss = createWanderers(4, { jumpShare: 0.9 });
  const latest: (Pawn | undefined)[] = [];
  world.readInput = (player, now) => {
    if (player === 0) return readBoss(player, now);
    const shift = shifts[player] as Shift;
    const own = latest[player];
    const mirror = world.pages[player]?.mirror;
    const step = Math.round(mirror?.visibleSteps.own ?? 0);
    const isClose = shift
      .thingsAt(step)
      .some(
        ({ x, z, y, halfWidth }) =>
          y === 0 &&
          own &&
          Math.abs(z - own.z) < 1 &&
          x - halfWidth - own.x > 0 &&
          x - halfWidth - own.x < 1.6,
      );
    return { ...run, jump: isClose };
  };
  const corrections: number[] = [];
  /** How far above the belt a thing was when a page saw it for the first time. */
  const firstHeights = new Map<number, number>();
  world.onCorrection = (player, meters) => {
    if (world.now > 2500 && player > 0) corrections.push(meters);
  };
  world.onFrame = (player) => {
    latest[player] = world.shownBy(player)[player];
    if (player === 0) return;
    const shift = shifts[player] as Shift;
    const { own = 0 } = world.pages[player]?.mirror.visibleSteps ?? {};
    for (const { id, y } of shift.thingsAt(Math.round(own))) {
      if (!firstHeights.has(id)) firstHeights.set(id, y);
    }
  };
  // Like the server, which sends the details as soon as they change.
  const underway: { at: number; text: string }[] = [];
  let sent = "";
  while (world.now < 22_000) {
    world.run(10);
    const text = JSON.stringify(rules.details);
    if (text !== sent) underway.push({ at: world.now + 130, text });
    sent = text;
    while (underway[0] && underway[0].at <= world.now) {
      const { text: arrived } = underway.shift() as { text: string };
      for (const shift of shifts) {
        shift.update(JSON.parse(arrived) as ForemanDetails);
      }
    }
  }
  expect(firstHeights.size).toBeGreaterThan(12);
  // Everything still hangs or falls, nothing appears out of thin air.
  for (const height of firstHeights.values()) {
    expect(height).toBeGreaterThan(0.4);
  }
  const wrong = corrections.filter((meters) => meters > 0.05);
  expect(wrong.length / corrections.length).toBeLessThan(0.08);
});
