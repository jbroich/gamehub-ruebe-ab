import { describe, expect, test, vi } from "vitest";
import { smugglerBoat as look } from "../src/client/minigames/smuggler-boat/smuggler-boat.ts";
import type { Moment } from "../src/client/minigames/moment.ts";
import {
  beats,
  bowLength,
  Canal,
  createBoats,
  createSmugglerBoatRules,
  findBeat,
  findBench,
  rateStroke,
  smugglerBoat,
  type SmugglerBoatDetails,
} from "../src/shared/minigames/smuggler-boat.ts";
import { idle, type Input, type Pawn } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

vi.setConfig({ testTimeout: 20_000 });

const pairs: SmugglerBoatDetails = {
  crews: [
    [0, 1],
    [2, 3],
  ],
};
const threes: SmugglerBoatDetails = {
  crews: [
    [0, 1, 2],
    [3, 4, 5],
  ],
};
const pull: Input = { ...idle, jump: true };
const beatAt = (index: number) => beats[index] ?? 0;

class Trip {
  readonly canal: Canal;
  pawns: readonly Pawn[];
  step = 0;

  constructor(details = pairs) {
    this.canal = new Canal(details);
    this.pawns = createBoats(details);
  }

  /** @param isPulling Whether somebody holds the key in this step. */
  runTo(
    step: number,
    isPulling: (position: number, step: number) => boolean = () => false,
  ): this {
    while (this.step < step) {
      this.step++;
      this.pawns = this.canal.move(
        this.pawns,
        this.pawns.map((_, position) =>
          isPulling(position, this.step) ? pull : idle,
        ),
        this.step,
      );
    }
    return this;
  }

  wayOf(team: number): number {
    return this.canal.leadOf(this.pawns, team)?.x ?? 0;
  }

  read(team = 0) {
    return this.canal.readBoat(this.pawns, team);
  }
}

/** Whether a key is down that is pressed so late after every beat. */
const isInTime = (step: number, late = 0) =>
  beats.some((beat) => step >= beat + late && step < beat + late + 4);

describe("the beat", () => {
  test("gets faster, and is the same for everybody", () => {
    const pauses = beats.slice(1).map((beat, index) => beat - beatAt(index));
    expect(pauses[0]).toBe(smugglerBoat.beat.slowest);
    expect(pauses.at(-1)).toBe(smugglerBoat.beat.fastest);
    expect(pauses).toEqual(pauses.toSorted((one, other) => other - one));
  });

  test("a stroke belongs to the closest one", () => {
    expect(findBeat(1)).toBe(0);
    expect(findBeat(beatAt(3) - 9)).toBe(3);
    expect(findBeat(beatAt(3) + 9)).toBe(3);
    expect(findBeat(beatAt(4) - 1)).toBe(4);
  });

  test("the closer, the better, and late is forgiven a bit more", () => {
    const rate = (late: number) => rateStroke(beatAt(5) + late);
    expect([-4, 0, 5].map(rate)).toEqual(["GOOD", "GOOD", "GOOD"]);
    expect([-5, 6, 10].map(rate)).toEqual(["FAIR", "FAIR", "FAIR"]);
    expect([-12, 13].map(rate)).toEqual(["POOR", "POOR"]);
  });
});

describe("a boat", () => {
  /** How far the first boat gets in ten seconds. */
  const wayWith = (
    isPulling?: (position: number, step: number) => boolean,
    details = pairs,
  ) => new Trip(details).runTo(300, isPulling).wayOf(0);

  test("is fast together, slow alone, and never stands still", () => {
    const nobody = wayWith();
    const alone = wayWith((position, step) => position === 0 && isInTime(step));
    const together = wayWith((_, step) => isInTime(step));
    expect(nobody).toBeGreaterThan(8);
    expect(alone).toBeGreaterThan(nobody + 3);
    expect(together).toBeGreaterThan(alone * 1.4);
  });

  test("is just as fast with three in it", () => {
    const isPulling = (_: number, step: number) => isInTime(step);
    expect(wayWith(isPulling, threes)).toBeCloseTo(wayWith(isPulling), 0);
  });

  test("hammering or holding the key is worse than listening", () => {
    const inTime = wayWith((_, step) => isInTime(step));
    const hammering = wayWith((_, step) => step % 4 < 2);
    const holding = wayWith(() => true);
    expect(hammering).toBeLessThan(inTime * 0.65);
    expect(holding).toBeLessThan(hammering);
    // But even whoever has understood nothing gets somewhere.
    expect(hammering).toBeGreaterThan(wayWith() + 2);
  });

  test("only leaps if everybody pulled well at the same beat", () => {
    const lateBy = (late: number) =>
      new Trip()
        .runTo(beatAt(1) + 15, (position, step) =>
          isInTime(step, position === 1 ? late : 0),
        )
        .read().togetherAt;
    expect(lateBy(3)).toBe(1);
    expect(lateBy(8)).toBe(-1);
  });

  test("everybody sits where they belong", () => {
    expect(findBench(threes, 4)).toEqual({ team: 1, bench: 1 });
    expect(() => findBench(threes, 6)).toThrow();
  });
});

describe("the gate", () => {
  const { gate } = smugglerBoat;
  const leanAgainst = () => {
    const trip = new Trip();
    trip.pawns = trip.pawns.map((pawn, position) => ({
      ...pawn,
      x: position < 2 ? gate.x - bowLength - 1 : 0,
    }));
    return trip;
  };
  const stepsUntilOpen = (isPulling?: (_: number, step: number) => boolean) => {
    const trip = leanAgainst();
    while (trip.canal.readGate(trip.pawns) < 1) {
      trip.runTo(trip.step + 1, isPulling);
      expect(trip.wayOf(0) + bowLength).toBeLessThan(gate.x);
    }
    return trip.step;
  };

  test("holds up whoever is there first, less if they pull", () => {
    const waiting = stepsUntilOpen();
    const pulling = stepsUntilOpen((_, step) => isInTime(step));
    expect(waiting).toBeLessThan(160);
    expect(pulling).toBeLessThan(waiting - 15);
  });

  test("never closes again", () => {
    const trip = leanAgainst().runTo(400);
    expect(trip.canal.readGate(trip.pawns)).toBe(1);
    expect(trip.wayOf(0)).toBeGreaterThan(gate.x);
  });
});

describe("the race", () => {
  test("the first boat at the lanterns wins with its whole crew", () => {
    const rules = createSmugglerBoatRules({ figureCount: 6, random: () => 0 });
    let { pawns } = rules;
    for (let step = 1; !rules.isOver; step++) {
      const inputs = pawns.map((_, position) =>
        isInTime(step, position < 3 ? 9 : 0) ? pull : idle,
      );
      pawns = rules.step(pawns, inputs, step);
    }
    expect(rules.rank()).toEqual([
      [3, 4, 5],
      [0, 1, 2],
    ]);
  });

  test("it ends even if nobody ever touches a key", () => {
    const rules = createSmugglerBoatRules({ figureCount: 4, random: () => 0 });
    let { pawns } = rules;
    for (let step = 1; !rules.isOver; step++)
      pawns = rules.step(pawns, [], step);
    expect(rules.rank().flat().toSorted()).toEqual([0, 1, 2, 3]);
  });
});

describe("what a page says about it", () => {
  const round = look.start(pairs, 4);
  const momentOf = (pawns: readonly Pawn[], step: number): Moment => ({
    phase: "PLAYING",
    startsIn: 0,
    step,
    seenStep: step,
    pawns,
    winners: [],
  });
  /** Everything that is told while a boat is rowed like this. */
  const listen = (own: number, lates: readonly number[]) => {
    round.join?.(own);
    const trip = new Trip();
    const texts: (string | undefined)[] = [];
    while (trip.step < beatAt(0) + 20) {
      const before = momentOf(trip.pawns, trip.step);
      trip.runTo(trip.step + 1, (position, step) =>
        isInTime(step, lates[position] ?? 0),
      );
      const now = momentOf(trip.pawns, trip.step);
      for (const { text } of round.findHappenings?.(now, before) ?? []) {
        texts.push(text);
      }
    }
    return texts;
  };

  test("everybody reads once what their own stroke was like", () => {
    expect(listen(1, [0, 8, 0, 0])).toEqual(["Zu spät"]);
    expect(listen(1, [0, -7, 0, 0])).toEqual(["Zu früh"]);
    expect(listen(1, [8, 0, 0, 0])).toEqual(["Genau!"]);
    expect(listen(0, [0, 0, 8, 8])).toEqual(["Zusammen!"]);
  });

  test("the score is the way of the whole boat", () => {
    const trip = new Trip().runTo(300, (position, step) =>
      position < 2 ? isInTime(step) : false,
    );
    const scoreOf = (position: number) =>
      round.readScore?.(position, momentOf(trip.pawns, 300))?.value ?? 0;
    expect(scoreOf(0)).toBe(scoreOf(1));
    expect(scoreOf(0)).toBeGreaterThan(scoreOf(2));
  });
});

test.each([4, 6])("the example shows a mistake and a leap (%i)", (count) => {
  for (const own of [-1, 0, count - 1]) {
    const demo = look.demo?.start(count, own);
    if (!demo) throw new Error("There should be one");
    const { rules, steer, length, star, captions } = demo;
    const details = rules.details as SmugglerBoatDetails;
    const canal = new Canal(details);
    const { team, bench } = findBench(details, star);
    let { pawns } = rules;
    const seen = new Set<string>();
    let leaps = 0;
    let last = -1;
    for (let step = 1; step <= length; step++) {
      pawns = rules.step(pawns, steer(pawns, step), step);
      const { strokes, togetherAt } = canal.readBoat(pawns, team);
      const quality = strokes[bench]?.quality;
      if (quality) seen.add(quality);
      if (togetherAt > last) leaps++;
      last = togetherAt;
    }
    expect([...seen].toSorted()).toEqual(["GOOD", "POOR"]);
    expect(leaps).toBeGreaterThan(3);
    expect(canal.leadOf(pawns, team)?.x).toBeGreaterThan(
      (canal.leadOf(pawns, 1 - team)?.x ?? 0) + 3,
    );
    for (const { text, from } of captions) {
      expect(text.length).toBeLessThanOrEqual(45);
      expect(from).toBeLessThan(length);
    }
  }
});

test("everybody gets every bench, sooner or later", () => {
  const leads = new Set<number>();
  for (let seed = 0; seed < 30; seed++) {
    const { details } = createSmugglerBoatRules({
      figureCount: 6,
      random: createRandom(seed),
    });
    for (const [lead = -1] of (details as SmugglerBoatDetails).crews) {
      leads.add(lead);
    }
  }
  expect(leads.size).toBe(6);
});
