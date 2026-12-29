import { describe, expect, test } from "vitest";
import {
  createHotPotatoRules,
  findGlow,
  findHolder,
  findPotatoOf,
  findYard,
  hotPotato,
  landsAt,
  lastStep,
} from "../src/shared/minigames/hot-potato.ts";
import {
  bodyRadius,
  idle,
  type Input,
  type Pawn,
  walkSpeed,
} from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

/** Plays on until a step, or for as long as nobody says stop. */
class Table {
  readonly rules;
  pawns: readonly Pawn[];
  step = 0;

  constructor(figureCount: number, seed = 3) {
    const random = createRandom(seed);
    this.rules = createHotPotatoRules({ figureCount, random });
    this.pawns = this.rules.pawns;
  }

  play(steer: (pawns: readonly Pawn[]) => Input[] = () => []): void {
    this.step++;
    this.pawns = this.rules.step(this.pawns, steer(this.pawns), this.step);
  }

  playUntil(isDone: () => boolean, steer?: () => Input[]): void {
    while (!isDone() && !this.rules.isOver) this.play(steer);
  }

  /** Puts somebody somewhere, and they stand still there. */
  place(position: number, x: number, z: number): void {
    this.pawns = this.pawns.map((pawn, at) =>
      at === position
        ? { ...pawn, x, z, velocityX: 0, velocityZ: 0, staggerSteps: 0 }
        : pawn,
    );
  }

  get potato() {
    const potato = this.rules.details.potatoes.at(-1);
    if (!potato) throw new Error("The fire has not spat yet");
    return potato;
  }

  get holder(): number {
    return findHolder(this.potato, this.step) ?? -1;
  }

  waitForPotato(): void {
    this.playUntil(() => this.rules.details.potatoes.length > 0);
    this.playUntil(() => this.step >= landsAt(this.potato));
  }
}

const alone = (table: Table) => {
  // Everybody into a corner of their own, far away from each other.
  const corners = [
    [-5, -3],
    [5, -3],
    [-5, 3],
    [5, 3],
  ] as const;
  corners.forEach(([x, z], position) => table.place(position, x, z));
};

describe("the yard", () => {
  test.each([2, 3, 4, 5, 6])("has room for %i, and no dead end", (count) => {
    const { halfWidth, halfDepth, obstacles } = findYard(count);
    const { pawns } = new Table(count).rules;
    expect(pawns).toHaveLength(count);
    for (const one of obstacles) {
      const beside = halfWidth - Math.abs(one.x) - one.halfWidth;
      const before = halfDepth - Math.abs(one.z) - one.halfDepth;
      expect(Math.min(beside, before)).toBeGreaterThan(2.6 * bodyRadius);
      for (const other of obstacles) {
        if (one === other) continue;
        const gapX =
          Math.abs(one.x - other.x) - one.halfWidth - other.halfWidth;
        const gapZ =
          Math.abs(one.z - other.z) - one.halfDepth - other.halfDepth;
        expect(Math.max(gapX, gapZ)).toBeGreaterThan(2.2 * bodyRadius);
      }
      for (const { x, z } of pawns) {
        const isInside =
          Math.abs(x - one.x) < one.halfWidth + bodyRadius &&
          Math.abs(z - one.z) < one.halfDepth + bodyRadius;
        expect(isInside).toBe(false);
      }
    }
  });
});

describe("the potato", () => {
  test("whoever touches somebody gets rid of it, and does not get it back at once", () => {
    const table = new Table(4);
    table.waitForPotato();
    const giver = table.holder;
    const taker = (giver + 1) % 4;
    alone(table);
    for (let step = 0; step < hotPotato.startledSteps + 1; step++) {
      table.play();
    }
    table.place(giver, 0, 2.5);
    table.place(taker, 1.1, 2.5);
    table.play();
    expect(table.holder).toBe(taker);
    // Both stand there, one of them startled, and nothing goes back.
    for (let step = 1; step < hotPotato.startledSteps; step++) {
      table.play();
      expect(table.holder).toBe(taker);
      expect(table.pawns[taker]?.staggerSteps).toBeGreaterThan(0);
    }
    table.play();
    table.play();
    expect(table.holder).toBe(giver);
  });

  test("a shove reaches further than a touch", () => {
    const table = new Table(4);
    table.waitForPotato();
    const giver = table.holder;
    const taker = (giver + 1) % 4;
    alone(table);
    for (let step = 0; step < hotPotato.startledSteps + 1; step++) {
      table.play();
    }
    table.place(giver, 0, 2.5);
    table.place(taker, 1.7, 2.5);
    table.play();
    expect(table.holder).toBe(giver);
    table.play(() =>
      table.pawns.map((_, at) => ({ ...idle, shove: at === giver })),
    );
    expect(table.holder).toBe(taker);
  });

  test("whoever has it is faster than everybody else", () => {
    const table = new Table(4);
    table.waitForPotato();
    const { holder } = table;
    alone(table);
    for (let step = 0; step < 14; step++) {
      table.play((pawns) =>
        pawns.map(({ x }) => ({ ...idle, x: -Math.sign(x) })),
      );
    }
    table.pawns.forEach(({ velocityX }, position) => {
      const share = position === holder ? 1 : hotPotato.paceWithout;
      expect(Math.abs(velocityX)).toBeCloseTo(walkSpeed * share, 1);
    });
  });

  test("bursts in somebody's hands, who flies, comes back and pays for it", () => {
    const table = new Table(4);
    table.waitForPotato();
    alone(table);
    const { holder } = table;
    const caughtAt = table.step;
    table.playUntil(() => table.potato.burst !== undefined);
    const age = table.step - caughtAt;
    expect(age).toBeGreaterThanOrEqual(hotPotato.leastBurnSteps - 1);
    expect(age).toBeLessThanOrEqual(hotPotato.mostBurnSteps);
    const { heat } = table.rules.details;
    const held = hotPotato.heatPerSecond * Math.floor((age + 1) / 30);
    expect(heat[holder]).toBe(hotPotato.burstHeat + held);
    let highest = 0;
    for (let step = 0; step < hotPotato.dazedSteps + 2; step++) {
      table.play();
      highest = Math.max(highest, table.pawns[holder]?.y ?? 0);
    }
    expect(highest).toBeGreaterThan(2.5);
    expect(table.pawns[holder]?.y).toBe(0);
    expect(table.pawns[holder]?.staggerSteps).toBe(0);
  });

  test("the next one flies to whoever is coldest", () => {
    const table = new Table(4);
    table.waitForPotato();
    alone(table);
    const first = table.holder;
    table.playUntil(() => table.rules.details.batch === 1);
    const { heat } = table.rules.details;
    const next = table.potato.passes[0]?.to ?? -1;
    expect(next).not.toBe(first);
    expect(heat[next]).toBe(Math.min(...heat));
  });

  test("with six, there are two, and nobody ever has both", () => {
    const table = new Table(6);
    const middle = { x: 0, z: 2.6 };
    let batches = 0;
    while (!table.rules.isOver) {
      // All of them in one place is the worst that can happen.
      table.play((pawns) =>
        pawns.map(({ x, z }) => ({
          ...idle,
          x: Math.sign(middle.x - x),
          z: Math.sign(middle.z - z),
        })),
      );
      const { potatoes, batch } = table.rules.details;
      batches = Math.max(batches, batch + 1);
      const holders = potatoes
        .filter(({ burst }) => !burst)
        .flatMap((potato) => findHolder(potato, table.step) ?? []);
      expect(new Set(holders).size).toBe(holders.length);
      expect(holders.length).toBeLessThanOrEqual(2);
    }
    expect(batches).toBe(hotPotato.batchCount);
  });
});

test("nobody but the server knows when it bursts", () => {
  // The same round once more, in which only the fuses are different.
  const play = (burn: number) => {
    let drawn = 0;
    const others = createRandom(5);
    const { potato, rules } = (() => {
      const table = new Table(4);
      const loaded = createHotPotatoRules({
        figureCount: 4,
        random: () => (drawn++ < hotPotato.batchCount ? burn : others()),
      });
      let { pawns } = loaded;
      for (let step = 1; step < 58 + hotPotato.leastBurnSteps - 2; step++) {
        pawns = loaded.step(pawns, [], step);
      }
      table.step = 200;
      return { potato: loaded.details.potatoes[0], rules: loaded };
    })();
    return JSON.stringify([rules.details, potato && findGlow(potato, 200)]);
  };
  expect(play(0.1)).toBe(play(0.9));
});

test("it looks the same from the moment on in which it may burst", () => {
  const potato = { id: 0, spitAt: 0, passes: [{ step: 28, to: 0 }] };
  const mayBurst = 28 + hotPotato.leastBurnSteps;
  expect(findGlow(potato, 28)).toBe(0);
  expect(findGlow(potato, mayBurst - 20)).toBeLessThan(1);
  expect(findGlow(potato, mayBurst)).toBe(1);
  expect(findGlow(potato, mayBurst + 60)).toBe(1);
});

test("the round is over in time, whatever anybody does", () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const table = new Table(4, seed);
    table.playUntil(() => false);
    expect(table.step).toBeLessThanOrEqual(lastStep + hotPotato.batchCount);
    expect(table.rules.rank().flat().toSorted()).toEqual([0, 1, 2, 3]);
    const { heat } = table.rules.details;
    expect(heat[table.rules.rank()[0]?.[0] ?? -1]).toBe(Math.min(...heat));
  }
});

test("whoever has none does not look for anybody", () => {
  const table = new Table(4);
  expect(findPotatoOf(table.rules.details, 0)).toBeUndefined();
});
