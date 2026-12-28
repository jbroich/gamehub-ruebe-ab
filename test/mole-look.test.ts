import { describe, expect, test } from "vitest";
import { mole as minigame } from "../src/client/minigames/mole/mole.ts";
import {
  creakSteps,
  MoleWatch,
} from "../src/client/minigames/mole/mole-watch.ts";
import {
  describeCrack,
  describeGate,
  describeTag,
  describeVerdict,
  writeNote,
} from "../src/client/minigames/mole/words.ts";
import type { Moment } from "../src/client/minigames/moment.ts";
import {
  createMolePawns,
  type MoleDetails,
  type MolePrivateDetails,
  type PassedGate,
} from "../src/shared/minigames/mole.ts";
import { idle, stepsPerSecond } from "../src/shared/movement.ts";

const names = ["Mia", "Jonas", "Lena", "Tom"];
const practice: PassedGate = {
  step: 20,
  rotten: -1,
  isCrash: false,
  pulls: [1, 1, 1, 1],
};
const honest: MolePrivateDetails = {
  isMole: false,
  partners: [],
  crack: { gate: 2, side: -1 },
};
const crash: PassedGate = {
  step: 138,
  rotten: 1,
  isCrash: true,
  pulls: [1, 0, -1, 1],
};
const details: MoleDetails = {
  figureCount: 4,
  practiceSide: -1,
  gates: [practice, crash],
};
const verdict = {
  step: 900,
  moles: [2],
  accused: [2, 0, 0, 2],
  hasCrewWon: true,
};

function momentAt(step: number, more: Partial<Moment> = {}): Moment {
  return {
    phase: "PLAYING",
    startsIn: 0,
    step,
    seenStep: step,
    pawns: createMolePawns(4),
    winners: [],
    ...more,
  };
}

describe("what a page shows", () => {
  test("planks creak before they break", () => {
    const watch = new MoleWatch(details, honest);
    expect(watch.countCrashes(momentAt(138))).toBe(0);
    expect(watch.findCrash(momentAt(138 + creakSteps - 1))).toBeUndefined();
    expect(watch.findCrash(momentAt(138 + creakSteps))).toEqual(crash);
    expect(watch.countCrashes(momentAt(700))).toBe(1);
    expect(watch.findCrash(momentAt(700))).toBeUndefined();
    // Everybody can see that it is the safe that does it, and where it stands.
    expect(watch.findCreak(momentAt(137))).toBe(0);
    expect(watch.findCreak(momentAt(138 + creakSteps / 2))).toBeCloseTo(0.5);
    expect(watch.findCreak(momentAt(138 + creakSteps))).toBe(0);
  });

  test("a crack is only there for its own gate", () => {
    const watch = new MoleWatch(details, honest);
    expect(watch.findCrack(momentAt(150))).toEqual(honest.crack);
    watch.update(details, { ...honest, crack: { gate: 0, side: 1 } });
    expect(watch.findCrack(momentAt(150))).toBeUndefined();
    // Whoever only watches sees none at all, except for the one that is public.
    expect(new MoleWatch(details).findCrack(momentAt(150))).toBeUndefined();
    const onlooker = new MoleWatch({ ...details, gates: [] });
    expect(onlooker.findCrack(momentAt(60))).toEqual({ gate: 0, side: -1 });
  });

  test("the note folds itself, and opens as long as the own key is down", () => {
    const watch = new MoleWatch({ figureCount: 4, gates: [] }, honest);
    watch.join(1);
    expect(watch.isNoteOpen(momentAt(10))).toBe(true);
    expect(watch.isNoteOpen(momentAt(300))).toBe(false);
    const up = { ...idle, z: -1 };
    watch.note([up, idle, idle, idle], 300);
    expect(watch.isNoteOpen(momentAt(300))).toBe(false);
    watch.note([idle, up, idle, idle], 301);
    expect(watch.isNoteOpen(momentAt(301))).toBe(true);
    // Prediction goes back a few steps, and the key is still down.
    watch.note([idle, idle, idle, idle], 290);
    expect(watch.isNoteOpen(momentAt(301))).toBe(true);
    const onlooker = new MoleWatch({ figureCount: 4, gates: [] });
    expect(onlooker.isNoteOpen(momentAt(10))).toBe(false);
  });

  test("nobody is on a team before the verdict", () => {
    for (const isMole of [true, false]) {
      const secrets = { ...honest, isMole };
      const round = minigame.start(details, 4, secrets);
      round.update({ ...details, accusingAt: 700 }, secrets);
      expect(round.teams).toBeUndefined();
      round.update({ ...details, accusingAt: 700, verdict }, secrets);
      expect(round.teams?.map(({ positions }) => positions)).toEqual([
        [2],
        [0, 1, 3],
      ]);
    }
  });

  test("public texts are the same on every page", () => {
    const pages = [honest, { ...honest, isMole: true }, undefined].map(
      (secrets) => minigame.start(details, 4, secrets),
    );
    for (const step of [10, 100, 150, 400]) {
      const moment = momentAt(step);
      const texts = pages.map((round) => [
        round.readMeter(moment),
        round.tellNews?.(moment, names),
        ...names.map((_, at) => [
          round.describePawn(at, moment),
          round.describeTag?.(at, moment),
        ]),
      ]);
      expect(texts[1]).toEqual(texts[0]);
      expect(texts[2]).toEqual(texts[0]);
    }
  });
});

describe("words", () => {
  test("notes are about equally long, whatever they say", () => {
    const notes = [
      writeNote(honest, names),
      writeNote({ ...honest, isMole: true }, names),
      writeNote({ ...honest, isMole: true, partners: [3] }, names),
    ];
    expect(new Set(notes).size).toBe(3);
    const lengths = notes.map(({ length }) => length);
    expect(Math.max(...lengths) - Math.min(...lengths)).toBeLessThan(16);
  });

  test("a gate names everybody who pulled to the rotten side", () => {
    expect(describeGate(crash, names)).toBe(
      "Rechts war morsch. Dahin zogen Mia und Tom.",
    );
    const alone: PassedGate = { ...crash, rotten: -1 };
    expect(describeGate(alone, names)).toBe(
      "Links war morsch. Dahin zog Lena.",
    );
    const nobody: PassedGate = { ...crash, pulls: [0, 0, 0, 0] };
    expect(describeGate(nobody, names)).toBe(
      "Rechts war morsch. Da wollte keiner hin.",
    );
    expect([describeCrack(-1), describeCrack(1)]).toEqual([
      "Links bricht es",
      "Rechts bricht es",
    ]);
  });

  test("the verdict counts only the honest ones", () => {
    expect(describeVerdict(verdict, names)).toBe(
      "Erwischt! Lena ist der Maulwurf. 2 von 3 lagen richtig.",
    );
    const lost = { ...verdict, accused: [1, 0, 0, 2], hasCrewWon: false };
    expect(describeVerdict(lost, names)).toBe(
      "Lena ist der Maulwurf. Nur einer lag richtig.",
    );
    expect(describeVerdict({ ...lost, accused: [1, 0, 0, 1] }, names)).toBe(
      "Lena ist der Maulwurf. Keiner lag richtig.",
    );
    expect(describeVerdict({ ...verdict, accused: [] }, names)).toBe(
      "Tresor ist durch. Lena ist der Maulwurf.",
    );
  });

  test("an arrow says where somebody pulls, and marks count fingers", () => {
    const watch = new MoleWatch({ figureCount: 4, gates: [] }, honest);
    const pawns = createMolePawns(4).map((pawn, at) => ({
      ...pawn,
      ride: { gauges: [], marks: [at === 0 ? -1 : 0, at < 2 ? 3 : -1] },
    }));
    const tagsAt = (step: number) =>
      names.map((_, at) => describeTag(watch, at, momentAt(step, { pawns })));
    expect(tagsAt(50)).toEqual(["←", "", "", ""]);
    watch.update({ ...details, accusingAt: 700 }, honest);
    expect(tagsAt(710)).toEqual(["", "", "", "!!"]);
    watch.update({ ...details, accusingAt: 700, verdict }, honest);
    expect(tagsAt(910)).toEqual(["!!", "", "Maulwurf", ""]);
  });
});

describe("happenings", () => {
  const collect = (secrets?: MolePrivateDetails) => {
    const round = minigame.start({ figureCount: 4, gates: [] }, 4, secrets);
    round.join?.(1);
    const told: { step: number; kind: string; text: string | undefined }[] = [];
    const all: MoleDetails = { ...details, accusingAt: 700, verdict };
    for (let step = 1; step < 960; step++) {
      // The news arrive as soon as the server has decided.
      const { accusingAt, verdict: end, ...first } = all;
      const news: MoleDetails = {
        ...first,
        gates: all.gates.filter((gate) => gate.step <= step),
        ...(step > 660 && accusingAt && { accusingAt }),
        ...(end && step >= end.step && { verdict: end }),
      };
      round.update(news, secrets);
      const [now, before] = [momentAt(step), momentAt(step - 1)];
      for (const { kind, text } of round.findHappenings?.(now, before) ?? []) {
        told.push({ step, kind, text });
      }
    }
    return told;
  };

  test("every gate is told once, and so is the end", () => {
    const told = collect(honest);
    expect(told.map(({ kind, text }) => [kind, text])).toEqual([
      ["BRING", "Hält!"],
      ["HIT", "Kracher!"],
      ["HIT", "Erwischt!"],
    ]);
  });

  test("are the same for the mole, the crew and whoever watches", () => {
    const own = collect(honest);
    expect(collect({ ...honest, isMole: true, partners: [3] })).toEqual(own);
    const seeing = { ...honest, crack: { gate: 1, side: 1 } } as const;
    expect(collect(seeing)).toEqual(own);
    expect(collect()).toEqual(own);
  });

  test("the arrow only knows what everybody knows", () => {
    const pages = [
      honest,
      { ...honest, isMole: true },
      { ...honest, crack: { gate: 1, side: 1 } as const },
      undefined,
    ];
    for (const secrets of pages) {
      const round = minigame.start({ ...details, gates: [] }, 4, secrets);
      expect(round.findTarget?.(1, momentAt(40))?.[0]).toBeGreaterThan(0.5);
      round.update(details, secrets);
      expect(round.findTarget?.(1, momentAt(200))).toBeUndefined();
      // Nobody has any points, and a number would only make somebody suspicious.
      expect(round.readScore).toBeUndefined();
    }
  });
});

test.each([
  [4, 0],
  [4, 2],
  [6, 5],
  [6, -1],
])("the demo shows a lie and what comes of it (%i, %i)", (count, own) => {
  const round = minigame.demo?.start(count, own);
  if (!round) throw new Error("There is no demo");
  const { rules, star, length, captions } = round;
  let { pawns } = rules;
  for (let step = 1; step <= length; step++) {
    pawns = rules.step(pawns, round.steer(pawns, step), step);
  }
  const {
    gates,
    accusingAt = Infinity,
    verdict,
  } = rules.details as MoleDetails;
  expect(gates.map(({ isCrash }) => isCrash)).toEqual([false, true]);
  expect(accusingAt).toBeLessThan(length - 60);
  // It ends before anybody is found out, because that is up to the players.
  expect(verdict).toBeUndefined();
  const fingers = pawns.map((pawn) => pawn.ride?.marks[1] ?? -1);
  expect(fingers.every((target) => target >= 0)).toBe(true);
  expect(fingers.filter((target) => target === star).length).toBe(1);
  expect(length).toBeLessThanOrEqual(15 * stepsPerSecond);
  for (const { text } of captions) expect(text.length).toBeLessThan(46);
  expect(minigame.goal?.length).toBeLessThan(61);
});
