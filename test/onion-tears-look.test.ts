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
  practiceCount: 1,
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
    expect(watch.findLook(0, momentAt(95))).toBe(1);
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
    expect(watch.findLook(1, momentAt(110))).toBe(1);
    const last = { ...late, opensAt: 102, ringAt: 115, cutAt: 145, step: 150 };
    watch.details = { ...details, log: [late, late, last], winner: 0 };
    expect(watch.isDecided).toBe(true);
    expect(watch.findLook(1, momentAt(400))).toBe("WEEPING");
    expect(watch.listCuts(momentAt(400))).toEqual([60, 60, 145]);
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

  const tell = (
    changes: Partial<OnionTearsDetails>,
    [first, second]: Slice["endings"] = slice.endings,
  ) => {
    const log = [
      ...(changes.log ?? []),
      { ...slice, endings: [first, second] },
    ];
    const all = { ...details, ...changes, log } as OnionTearsDetails;
    return describeSlice(all, log.length - 1, 40, names);
  };

  test("say who dared more, and why", () => {
    expect(describeSlice(details, 0, 5, names)).toBeUndefined();
    expect(tell({})).toEqual({
      kind: "RESULT",
      title: "Jonas ist mutiger!",
      reason: "Mia hat zuerst gekniffen.",
      winner: 1,
    });
    expect(tell({}, ["BRAVE", "LATE"])).toMatchObject({
      title: "Zwiebel im Auge!",
      reason: "Jonas hat zu spät zugemacht.",
      winner: 0,
    });
    const both = tell({}, ["LATE", "LATE"]);
    expect(both).toMatchObject({ title: "Beide heulen!" });
    expect(both?.winner).toBeUndefined();
    expect(tell({}, ["BRAVE", "BRAVE"])?.title).toBe("Keine Träne!");
  });

  test("say what is at stake, and why it is over", () => {
    expect(tell({ log: [slice] })?.outlook).toBe(
      "Noch eine Träne, und Mia verliert.",
    );
    const other: Slice = { ...slice, endings: ["BRAVE", "LATE"] };
    expect(tell({ log: [slice, other, other] })?.outlook).toBe(
      "Die nächste Träne entscheidet.",
    );
    expect(tell({ log: [slice, slice], winner: 1 })).toEqual({
      kind: "END",
      title: "Jonas gewinnt!",
      reason: "Mia hat 3 Tränen, Jonas nur 0.",
      winner: 1,
    });
    const even = tell({ log: [other], winner: 1 });
    expect(even?.reason).toBe("Gleich viele Tränen. Das Los entscheidet.");
  });

  test("the first slice is for practice, and that is announced", () => {
    const round = look.start(running, 2);
    const tellNews = (step: number) => round.tellNews?.(momentAt(step), names);
    expect(tellNews(5)).toMatch(/^Zum Üben/);
    expect(round.readMeter(momentAt(5))).toEqual({
      value: "0:0",
      caption: "nur Übung",
    });
    const log = [{ ...slice, isPractice: true }];
    round.update({ ...details, practiceCount: 1, log });
    expect(round.readBreak?.(momentAt(90), names)?.outlook).toBe(
      "Ab jetzt gibt es Tränen.",
    );
    expect(tellNews(105)).toBe("");
    expect(round.readMeter(momentAt(105))).toEqual({
      value: "0:0",
      caption: "bei 3 ist Schluss",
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

test.each([0, 1, -1])("the demo shows both ways to shed a tear (%i)", (own) => {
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
    ["BRAVE", "LATE"],
  ]);
  const { step: last = Infinity } = log.at(-1) ?? {};
  expect(length - last).toBeGreaterThan(1.4 * stepsPerSecond);
});
