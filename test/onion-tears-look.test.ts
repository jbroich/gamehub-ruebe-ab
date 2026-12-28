import { describe, expect, test } from "vitest";
import type { Moment } from "../src/client/minigames/moment.ts";
import { onionTears as look } from "../src/client/minigames/onion-tears/onion-tears.ts";
import { OnionWatch } from "../src/client/minigames/onion-tears/onion-watch.ts";
import {
  describeSlice,
  writeMargin,
} from "../src/client/minigames/onion-tears/words.ts";
import {
  createOnionTearsPawns,
  onionTears,
  type OnionTearsDetails,
  type Slice,
} from "../src/shared/minigames/onion-tears.ts";
import { idle, stepsPerSecond } from "../src/shared/movement.ts";

const slice: Slice = {
  opensAt: 1,
  ringAt: 20,
  cutAt: 60,
  step: 66,
  closedAt: [50.4, 56.4],
  endings: ["COWARD", "BRAVE"],
  isPractice: false,
};
const next = { opensAt: 102, ringAt: 115, cutAt: 145 };
const details: OnionTearsDetails = {
  practiceCount: 0,
  cut: next,
  closedAt: [-1, -1],
  log: [slice],
};
/** The same slice, before anybody knows how it ends. */
const running: OnionTearsDetails = {
  practiceCount: 2,
  cut: slice,
  closedAt: [-1, -1],
  log: [],
};

function momentAt(seenStep: number, more: Partial<Moment> = {}): Moment {
  return {
    phase: "PLAYING",
    startsIn: 0,
    step: seenStep + 5,
    seenStep,
    pawns: createOnionTearsPawns(),
    winners: [],
    ...more,
  };
}

describe("what a page shows", () => {
  test("the ring closes exactly when the knife is down", () => {
    const watch = new OnionWatch(running);
    expect(watch.findRing(momentAt(19))).toBeUndefined();
    expect(watch.findRing(momentAt(40))).toBeCloseTo(0.5);
    expect(watch.findRing(momentAt(60))).toBe(1);
    // Everybody compares what they see, so the own step does not matter.
    expect(watch.findRing(momentAt(40, { step: 58 }))).toBeCloseTo(0.5);
    watch.details = details;
    expect(watch.findRing(momentAt(80))).toBeUndefined();
  });

  test("eyes are shut when the other one sees it, and the own ones at once", () => {
    const watch = new OnionWatch(running);
    watch.join(0);
    expect(watch.isShut(0, momentAt(30))).toBe(false);
    watch.note([{ ...idle, jump: true }, idle], 36);
    expect(watch.isShut(0, momentAt(31))).toBe(true);
    expect(watch.isShut(1, momentAt(31))).toBe(false);
    watch.details = { ...running, closedAt: [31, 40] };
    expect(watch.isShut(1, momentAt(39))).toBe(false);
    expect(watch.isShut(1, momentAt(40))).toBe(true);
    // The next slice begins with open eyes, even if the key is still down.
    watch.details = details;
    watch.note([{ ...idle, jump: true }, idle], 110);
    expect(watch.isShut(0, momentAt(105))).toBe(false);
  });

  test("nothing of the end before everybody sees it", () => {
    const watch = new OnionWatch(details);
    expect(watch.readTears(momentAt(65))).toEqual([0, 0]);
    expect(watch.findEnding(0, momentAt(65))).toBeUndefined();
    expect(watch.findLook(0, momentAt(65))).toBe("SHUT");
    expect(watch.readTears(momentAt(66))).toEqual([1, 0]);
    expect(watch.findEnding(0, momentAt(66))).toBe("COWARD");
    // Then they look again, and one of them looks worse than before.
    expect(watch.findLook(0, momentAt(95))).toBe(2);
    expect(watch.findLook(1, momentAt(95))).toBe(0);
  });

  test("whoever is too late cries, and whoever has lost does not stop", () => {
    const late: Slice = {
      ...slice,
      closedAt: [50, -1],
      endings: ["BRAVE", "LATE"],
    };
    const watch = new OnionWatch({ ...details, log: [late] });
    expect(watch.findLook(1, momentAt(70))).toBe("WEEPING");
    expect(watch.findLook(1, momentAt(110))).toBe(2);
    const last = { ...late, opensAt: 102, ringAt: 115, cutAt: 145, step: 150 };
    watch.details = { ...details, log: [late, last] };
    expect(watch.isDecided).toBe(true);
    expect(watch.findLook(1, momentAt(400))).toBe("WEEPING");
    expect(watch.listCuts(momentAt(400))).toEqual([60, 145]);
  });
});

describe("words", () => {
  const names = ["Mia", "Jonas"];

  test("both moments can be compared", () => {
    expect([writeMargin(slice, 0), writeMargin(slice, 1)]).toEqual([
      "0,32 s vorher",
      "0,12 s vorher",
    ]);
    expect(writeMargin({ ...slice, closedAt: [-1, 60] }, 0)).toBe("zu spät");
  });

  test("say who it was, and why", () => {
    expect(describeSlice(slice, names)).toBe("Mia hat zuerst gekniffen.");
    const describe = (first: Slice["endings"][0], second: typeof first) =>
      describeSlice({ ...slice, endings: [first, second] }, names);
    expect(describe("BRAVE", "LATE")).toBe(
      "Jonas kriegt die Zwiebel ins Auge.",
    );
    expect(describe("LATE", "LATE")).toBe("Beide voll erwischt.");
    expect(describe("BRAVE", "BRAVE")).toBe("Genau gleich mutig.");
  });

  test("the first slices are for practice, and that is announced", () => {
    const round = look.start(running, 2);
    const tell = (step: number) => round.tellNews?.(momentAt(step), names);
    expect(tell(5)).toMatch(/^Zum Üben/);
    expect(round.readMeter(momentAt(5))).toEqual({
      value: "1/2",
      caption: "Übung",
    });
    const practice = { ...slice, isPractice: true };
    const log = [practice, practice];
    round.update({ ...details, practiceCount: 2, log });
    expect(tell(105)).toBe("Ab jetzt gibt es Tränen");
    expect(round.readMeter(momentAt(105))).toEqual({
      value: "1",
      caption: "Scheibe",
    });
    expect(round.readScore?.(0, momentAt(105))?.value).toBe(0);
  });
});

test("everybody hears once how both got through a slice", () => {
  const round = look.start(running, 2);
  const told = [];
  for (let step = 1; step < 130; step++) {
    if (step === 64) round.update(details);
    const [now, before] = [momentAt(step), momentAt(step - 1)];
    for (const one of round.findHappenings?.(now, before) ?? []) {
      told.push([step, one.position, one.kind, one.text]);
    }
  }
  expect(told).toEqual([[66, 0, "LOSE", "Feigling!"]]);
  expect(round.readScore?.(0, momentAt(70))).toEqual({
    value: 1,
    goal: onionTears.mostTears,
    isLowBest: true,
  });
});

test.each([0, 1, -1])("the demo shows all three endings (%i)", (own) => {
  const round = look.demo?.start(2, own);
  if (!round) throw new Error("There is no demo");
  const { rules, star, length } = round;
  for (let step = 1; step <= length; step++) {
    rules.step(rules.pawns, round.steer(rules.pawns, step), step);
  }
  const { log } = rules.details as OnionTearsDetails;
  const [mine, other] = star === 0 ? ([0, 1] as const) : ([1, 0] as const);
  expect(log.map(({ endings }) => [endings[mine], endings[other]])).toEqual([
    ["COWARD", "BRAVE"],
    ["BRAVE", "COWARD"],
    ["BRAVE", "LATE"],
  ]);
  expect(rules.rank()[0]).toEqual([star]);
  const { step: last = Infinity } = log.at(-1) ?? {};
  expect(length - last).toBeGreaterThan(1.4 * stepsPerSecond);
});
