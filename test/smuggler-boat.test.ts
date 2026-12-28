import { describe, expect, test, vi } from "vitest";
import {
  bowLength,
  Canal,
  createBoats,
  createSmugglerBoatRules,
  findBench,
  smugglerBoat,
  type Hazard,
  type SmugglerBoatDetails,
} from "../src/shared/minigames/smuggler-boat.ts";
import { idle, type Input, type Pawn } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { placeOn, speedsOf } from "../src/shared/vehicle.ts";

vi.setConfig({ testTimeout: 20_000 });

const pairs: SmugglerBoatDetails = {
  seed: 1,
  crews: [
    [0, 1],
    [2, 3],
  ],
};
const threes: SmugglerBoatDetails = {
  seed: 1,
  crews: [
    [0, 1, 2],
    [3, 4, 5],
  ],
};
const pull: Input = { ...idle, jump: true };

/** Both boats on a canal without anything in it, unless a test says so. */
class Trip {
  readonly canal: Canal;
  pawns: readonly Pawn[];
  #step = 0;

  constructor(details = pairs, hazards: readonly Hazard[] = []) {
    this.canal = new Canal(details);
    this.canal.hazardsAt = () => [...hazards];
    // The second boat waits far away.
    this.pawns = createBoats(details).map((pawn, position) =>
      details.crews[1]?.includes(position)
        ? { ...pawn, z: 4 }
        : { ...pawn, z: 0 },
    );
  }

  /** @param steer What somebody does, by position. All others do nothing. */
  run(
    steps: number,
    steer: (step: number) => Partial<Record<number, Input>> = () => ({}),
  ): this {
    for (; steps > 0; steps--) {
      this.#step++;
      const inputs = steer(this.#step);
      this.pawns = this.canal.move(
        this.pawns,
        this.pawns.map((_, position) => inputs[position] ?? idle),
        this.#step,
      );
    }
    return this;
  }

  get boat(): Pawn {
    return this.pawns[0] as Pawn;
  }

  get state() {
    return this.canal.readBoat(this.pawns, 0);
  }
}

/** One stroke after the other, with some steps in between. */
const inRhythm = (delay = 0) => {
  const isPulling = (step: number) => ((step % 31) + 31) % 31 < 17;
  return (step: number) => ({
    0: { ...idle, jump: isPulling(step) },
    1: { ...idle, jump: isPulling(step - delay) },
  });
};

describe("rowing", () => {
  test("goes straight and fast if both pull at the same time", () => {
    const { boat } = new Trip().run(240, inRhythm());
    expect(boat.z).toBeCloseTo(0);
    expect(boat.x).toBeGreaterThan(38);
  });

  test("is slower and never straight without a common rhythm", () => {
    let widest = 0;
    const trip = new Trip();
    for (let step = 0; step < 240; step++) {
      trip.run(1, inRhythm(15));
      widest = Math.max(widest, Math.abs(trip.boat.facingZ));
    }
    expect(widest).toBeGreaterThan(0.05);
    const together = new Trip().run(240, inRhythm()).boat.x;
    expect(trip.boat.x).toBeLessThan(together * 0.8);
  });

  test("turns the boat to the other side if only one pulls", () => {
    const left = new Trip().run(14, () => ({ 0: pull })).boat;
    const right = new Trip().run(14, () => ({ 1: pull })).boat;
    // The left one sits further away from the camera.
    expect(left.facingZ).toBeGreaterThan(0.12);
    expect(right.facingZ).toBeCloseTo(-left.facingZ);
  });

  test("brakes whoever leaves the oar in the water", () => {
    const both = () => ({ 0: pull, 1: pull });
    const fast = new Trip().run(120, inRhythm());
    const { pawns } = fast;
    const drifting = speedsOf(fast.run(40).boat).ahead;
    fast.pawns = pawns;
    const braking = speedsOf(fast.run(40, both).boat).ahead;
    expect(braking).toBeLessThan(drifting * 0.6);
  });

  test("is worth nothing if somebody only hits the water", () => {
    const hectic = (step: number) => {
      const input = { ...idle, jump: step % 4 < 2 };
      return { 0: input, 1: input };
    };
    const { boat } = new Trip().run(240, hectic);
    expect(boat.x).toBeLessThan(24);
  });

  test("everybody stays on their bench", () => {
    const { pawns } = new Trip().run(90, inRhythm(9));
    const [first, second] = pawns as [Pawn, Pawn];
    const { x, z } = placeOn(first, -0.3);
    expect(Math.hypot(second.x - x, second.z - z)).toBeLessThan(0.01);
  });
});

describe("with three", () => {
  test("the last one steers, but only while the boat moves", () => {
    const turned = (helm: number) =>
      new Trip(threes)
        .run(60, inRhythm())
        .run(25, (step) => ({ ...inRhythm()(step), 2: { ...idle, z: helm } }))
        .boat.facingZ;
    expect(turned(1)).toBeGreaterThan(0.25);
    expect(turned(-1)).toBeLessThan(-0.25);
    const { boat } = new Trip(threes).run(60, () => ({ 2: { ...idle, z: 1 } }));
    expect(boat.facingZ).toBeCloseTo(0);
  });

  test("a boat is heavier", () => {
    const light = new Trip().run(120, inRhythm()).boat.x;
    const heavy = new Trip(threes).run(120, inRhythm()).boat.x;
    expect(heavy).toBeLessThan(light);
  });
});

describe("what lies in the way", () => {
  const { barge, buoy } = smugglerBoat;
  const bargeAt = (x: number, z: number): Hazard => ({
    id: 0,
    kind: "BARGE",
    x,
    z,
    halfWidth: barge.halfWidth,
    halfDepth: barge.halfDepth,
    height: 1,
  });
  const buoyAt = (x: number, z: number): Hazard => ({
    ...bargeAt(x, z),
    kind: "BUOY",
    halfWidth: buoy.half,
    halfDepth: buoy.half,
  });

  test("a barge stops the boat, and everybody loses their oars", () => {
    const trip = new Trip(pairs, [bargeAt(20, 0)]);
    let longest = 0;
    for (let step = 0; step < 150; step++) {
      trip.run(1, inRhythm());
      longest = Math.max(longest, trip.state.daze);
      const bow = trip.boat.x + bowLength;
      const isBeside = Math.abs(trip.boat.z) > barge.halfDepth;
      if (!isBeside) expect(bow).toBeLessThan(20 - barge.halfWidth + 0.2);
    }
    expect(longest).toBe(smugglerBoat.crashSteps);
  });

  test.each([-3.7, -1, 0, 2, 3.7])(
    "nobody ever gets stuck in front of a barge (%d)",
    (z) => {
      const trip = new Trip(pairs, [bargeAt(16, z)]);
      trip.pawns = trip.pawns.map((pawn, position) =>
        position < 2 ? { ...pawn, z: z * 0.9 } : pawn,
      );
      trip.run(420, inRhythm());
      expect(trip.boat.x).toBeGreaterThan(24);
    },
  );

  test("nobody hits the same barge again and again", () => {
    const trip = new Trip(pairs, [bargeAt(16, 2)]);
    trip.pawns = trip.pawns.map((pawn, position) =>
      position < 2 ? { ...pawn, z: 2 } : pawn,
    );
    let crashes = 0;
    for (let step = 0; step < 300; step++) {
      const before = trip.state.daze;
      trip.run(1, inRhythm());
      if (trip.state.daze > before) crashes++;
    }
    // Whoever aims right at the middle of it may touch it once more.
    expect(crashes).toBeGreaterThan(0);
    expect(crashes).toBeLessThan(3);
  });

  test("a buoy costs speed and then gives way", () => {
    const free = new Trip().run(150, inRhythm()).boat.x;
    const trip = new Trip(pairs, [buoyAt(12, 0.2)]).run(150, inRhythm());
    expect(trip.boat.x).toBeGreaterThan(14);
    expect(trip.boat.x).toBeLessThan(free - 3);
  });

  test("two boats push each other aside", () => {
    const trip = new Trip();
    trip.pawns = trip.pawns.map((pawn, position) =>
      position < 2 ? pawn : { ...pawn, z: 0.8 },
    );
    trip.run(10);
    const [first, , second] = trip.pawns as [Pawn, Pawn, Pawn];
    expect(second.z - first.z).toBeGreaterThan(1.35);
    expect(trip.state.daze).toBe(0);
  });
});

describe("the canal", () => {
  test("looks the same for everybody, and barges come closer", () => {
    const [one, other] = [new Canal(pairs), new Canal(pairs)];
    expect(one.hazardsAt(90)).toEqual(other.hazardsAt(90));
    const before = one.hazardsAt(0).find(({ kind }) => kind === "BARGE");
    const after = one.hazardsAt(60).find(({ id }) => id === before?.id);
    expect(after?.x).toBeCloseTo(
      (before?.x ?? 0) - 2 * smugglerBoat.barge.speed,
    );
  });

  test("always leaves a way that is wide enough", () => {
    for (let seed = 0; seed < 80; seed++) {
      const canal = new Canal({ ...pairs, seed });
      for (const hazard of canal.hazardsAt(0)) {
        const { halfDepth } = smugglerBoat;
        const above = hazard.z - hazard.halfDepth + halfDepth;
        const below = halfDepth - hazard.z - hazard.halfDepth;
        expect(Math.max(above, below)).toBeGreaterThan(2.5);
        expect(hazard.x).toBeGreaterThan(12);
      }
    }
  });
});

describe("the wake", () => {
  /** How far a boat gets on its own, this far behind the other one. */
  const driftBehind = (distance: number, beside: number) => {
    const trip = new Trip();
    const start = 20 - distance;
    trip.pawns = trip.pawns.map((pawn, position) =>
      position < 2
        ? { ...pawn, x: start, z: 0 }
        : { ...pawn, x: 20, z: beside },
    );
    return trip.run(30).boat.x - start;
  };

  test("takes along whoever is right behind, and nobody else", () => {
    expect(driftBehind(8, 0)).toBeGreaterThan(1);
    expect(driftBehind(8, 3)).toBeCloseTo(0);
    expect(driftBehind(16, 0)).toBeCloseTo(0);
    // Whoever is ahead gets nothing.
    expect(driftBehind(-8, 0)).toBeCloseTo(0);
  });
});

describe("the lock", () => {
  const { lock } = smugglerBoat;
  /** Both boats in front of the gate, that far away. */
  const openAt = (first: number, second: number) => {
    const trip = new Trip();
    trip.pawns = trip.pawns.map((pawn, position) => ({
      ...pawn,
      x: lock.x - bowLength - (position < 2 ? first : second),
    }));
    return trip;
  };
  const together = () => ({ 0: pull, 1: pull });

  test("stays closed until somebody pushes", () => {
    const trip = openAt(6, 9).run(200);
    expect(trip.canal.readLock(trip.pawns)).toBe(0);
  });

  test("holds up whoever is there first, and then never closes again", () => {
    const trip = openAt(1, 40);
    trip.run(lock.openSteps - 5, together);
    expect(trip.boat.x + bowLength).toBeLessThan(lock.x + 0.2);
    // It only costs time, nobody loses an oar.
    expect(trip.boat.staggerSteps).toBe(0);
    trip.run(150, (step) => (step % 31 < 17 ? together() : {}));
    expect(trip.canal.readLock(trip.pawns)).toBe(1);
    expect(trip.boat.x).toBeGreaterThan(lock.x + 3);
  });

  test("no barge is ever in the gate while boats still need it", () => {
    for (let seed = 0; seed < 100; seed++) {
      const canal = new Canal({ ...pairs, seed });
      for (const { kind, x, halfWidth } of canal.hazardsAt(0)) {
        if (kind === "BARGE") expect(x + halfWidth).toBeLessThan(lock.x);
        else expect(Math.abs(x - lock.x)).toBeGreaterThan(4);
      }
    }
  });
});

describe("the race", () => {
  const play = (steer: (step: number) => Partial<Record<number, Input>>) => {
    const rules = createSmugglerBoatRules({
      figureCount: 4,
      random: () => 0,
    });
    let { pawns } = rules;
    let step = 0;
    while (!rules.isOver) {
      step++;
      const inputs = steer(step);
      pawns = rules.step(
        pawns,
        pawns.map((_, position) => inputs[position] ?? idle),
        step,
      );
    }
    return { rules, step };
  };

  test("whoever arrives first wins with the whole crew", () => {
    const { rules, step } = play(inRhythm());
    expect(rules.rank()).toEqual([
      [0, 1],
      [2, 3],
    ]);
    expect(step).toBeLessThan(smugglerBoat.longest);
  });

  test("ends at some point even if nobody rows", () => {
    const { rules, step } = play(() => ({}));
    expect(step).toBe(smugglerBoat.longest);
    expect(rules.rank().flat().toSorted()).toEqual([0, 1, 2, 3]);
  });

  test("everybody gets every bench, sooner or later", () => {
    const rowers = new Set<number>();
    for (let seed = 0; seed < 30; seed++) {
      const { details } = createSmugglerBoatRules({
        figureCount: 6,
        random: createRandom(seed),
      });
      for (const [left = -1] of (details as SmugglerBoatDetails).crews) {
        rowers.add(left);
      }
    }
    expect(rowers.size).toBe(6);
    expect(findBench(threes, 5)).toEqual({ team: 1, bench: "STERN" });
    expect(() => findBench(threes, 6)).toThrow();
  });
});
