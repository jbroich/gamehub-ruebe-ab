import { describe, expect, test } from "vitest";
import { mole as minigame } from "../src/client/minigames/mole/mole.ts";
import {
  creakSteps,
  MoleWatch,
} from "../src/client/minigames/mole/mole-watch.ts";
import {
  advise,
  arrows,
  describeGate,
  describeRole,
  describeTag,
  describeVerdict,
  writeNote,
} from "../src/client/minigames/mole/words.ts";
import type { Moment } from "../src/client/minigames/moment.ts";
import {
  createMolePawns,
  findGateStep,
  mole as rules,
  type MoleDetails,
  type MolePrivateDetails,
  type PassedGate,
} from "../src/shared/minigames/mole.ts";
import { idle, stepsPerSecond } from "../src/shared/movement.ts";

const names = ["Mia", "Jonas", "Lena", "Tom"];
const practice: PassedGate = {
  step: findGateStep(0),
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
  step: findGateStep(1),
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
  const second = findGateStep(1);
  const choosing = second + rules.haltSteps + 5;

  test("planks creak before they break", () => {
    const watch = new MoleWatch(details, honest);
    const broken = second + creakSteps;
    expect(watch.countCrashes(momentAt(second))).toBe(0);
    expect(watch.findCrash(momentAt(broken - 1))).toBeUndefined();
    expect(watch.findCrash(momentAt(broken))).toEqual(crash);
    expect(watch.countCrashes(momentAt(second + 300))).toBe(1);
    expect(watch.findCrash(momentAt(second + 300))).toBeUndefined();
    // Everybody can see that it is the safe that does it, and where it stands.
    expect(watch.findCreak(momentAt(second - 1))).toBe(0);
    expect(watch.findCreak(momentAt(second + creakSteps / 2))).toBeCloseTo(0.5);
    expect(watch.findCreak(momentAt(broken))).toBe(0);
  });

  test("the next rotten side only shows once the last one is over", () => {
    const watch = new MoleWatch(details, honest);
    expect(watch.findCrack(momentAt(second + 20))).toBeUndefined();
    expect(watch.findCrack(momentAt(choosing))).toEqual(honest.crack);
    watch.update(details, { ...honest, crack: { gate: 0, side: 1 } });
    expect(watch.findCrack(momentAt(choosing))).toBeUndefined();
    // Whoever only watches sees none at all, except for the one that is public.
    const visitor = new MoleWatch(details);
    expect(visitor.findCrack(momentAt(choosing))).toBeUndefined();
    const onlooker = new MoleWatch({ ...details, gates: [] });
    expect(onlooker.findCrack(momentAt(80))).toEqual({ gate: 0, side: -1 });
  });

  test("one line says what to do, and only the held key makes a difference", () => {
    const blind = { ...honest, crack: { gate: 2, side: 0 } } as const;
    const say = (secrets: MolePrivateDetails, step: number, isHeld = false) => {
      const watch = new MoleWatch(details, secrets);
      watch.join(1);
      watch.note([idle, { ...idle, z: isHeld ? -1 : 0 }], step);
      return advise(watch, momentAt(step), names);
    };
    expect(say(honest, choosing)).toEqual({
      kind: "KNOW",
      rotten: -1,
      text: "Nur du siehst es: links morsch. Zieh nach rechts!",
    });
    expect(say(blind, choosing).text).toBe(
      "Einer kennt die gute Seite. Wem glaubst du?",
    );
    const turned = { isMole: true, insight: -1 } as const;
    for (let step = 70; step < 420; step += 7) {
      for (const secrets of [honest, blind]) {
        const sneaky = { ...secrets, ...turned };
        expect(say(sneaky, step)).toEqual(say(secrets, step));
      }
    }
    const [mole, crew] = [{ ...blind, ...turned }, blind].map(
      (secrets) => say(secrets, choosing, true).text,
    );
    expect(mole).toBe(
      "Du bist der Maulwurf. Links ist morsch, da soll er hin!",
    );
    expect(crew).toContain("ehrlich");
    expect(crew).not.toMatch(/links|rechts/i);
  });

  test("every pull to the rotten side stays on record", () => {
    const watch = new MoleWatch(details, honest);
    const marksAt = (step: number) =>
      names.map((_, at) => watch.listMarks(at, momentAt(step)).join());
    // Practice does not count, and nobody hears of it before the planks break.
    expect(marksAt(second + 5)).toEqual(["", "", "", ""]);
    const marks = ["WRONG", "NOTHING", "RIGHT", "WRONG"];
    expect(marksAt(second + creakSteps)).toEqual(marks);
    expect(marksAt(choosing + 60)).toEqual(marks);
    const tags = names.map((_, at) =>
      describeTag(watch, at, momentAt(second + creakSteps + 3)),
    );
    expect(tags).toEqual(["X", "", "", "X"]);
  });

  test("everybody sees where the safe is heading", () => {
    const watch = new MoleWatch({ figureCount: 4, gates: [] }, honest);
    const pulledBy = (pulls: readonly number[]) => {
      const pawns = createMolePawns(4).map((pawn, at) => ({
        ...pawn,
        ride: { gauges: [], marks: [pulls[at] ?? 0, -1] },
      }));
      return watch.findGoal(momentAt(findGateStep(0) - 40, { pawns }));
    };
    expect(pulledBy([0, 1, 0, 0])).toBe(rules.reach);
    expect(pulledBy([-1, -1, -1, 1])).toBe(-rules.reach);
    expect(pulledBy([1, 1, -1, -1])).toBe(0);
  });

  test("the note folds itself, and opens as long as the own key is down", () => {
    const watch = new MoleWatch({ figureCount: 4, gates: [] }, honest);
    watch.join(1);
    // The large card says the same, so nobody has to find the key first.
    expect(watch.isRoleShown(momentAt(10))).toBe(true);
    expect(watch.isNoteOpen(momentAt(10))).toBe(false);
    expect(watch.isRoleShown(momentAt(300))).toBe(false);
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
    expect(onlooker.isRoleShown(momentAt(10))).toBe(false);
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
    for (const step of [10, 100, 250, 305, 350, 400]) {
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
    const mole = { ...honest, isMole: true };
    const pair = { ...mole, partners: [3] };
    const notes = [
      writeNote(honest, 0, names),
      writeNote(mole, 0, names),
      writeNote(mole, 1, names),
      writeNote(pair, 0, names),
      writeNote(pair, -1, names),
    ];
    expect(new Set(notes).size).toBe(5);
    const lengths = notes.map(({ length }) => length);
    expect(Math.max(...lengths) - Math.min(...lengths)).toBeLessThan(16);
    const roles = [honest, mole, pair].map((one) => describeRole(one, names));
    expect(roles.map(({ name }) => name.length)).toEqual([7, 8, 8]);
    expect(roles[2]?.task).toContain("Tom");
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
    const all: PassedGate = { ...crash, pulls: [1, 1, 1, 1] };
    expect(describeGate(all, names)).toBe(
      "Rechts war morsch. Und alle zogen hin.",
    );
  });

  test("the verdict counts only the honest ones", () => {
    expect(describeVerdict(verdict, names)).toBe(
      "Erwischt! Lena ist der Maulwurf.",
    );
    const lost = { ...verdict, accused: [1, 0, 0, 2], hasCrewWon: false };
    expect(describeVerdict(lost, names)).toBe(
      "Lena ist der Maulwurf. Nur einer lag richtig.",
    );
    expect(describeVerdict({ ...lost, accused: [1, 0, 0, 1] }, names)).toBe(
      "Lena ist der Maulwurf. Keiner lag richtig.",
    );
    expect(describeVerdict({ ...verdict, accused: [] }, names)).toBe(
      "Tresor heil durch! Lena ist der Maulwurf.",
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
    expect(tagsAt(50)).toEqual([arrows[-1], "", "", ""]);
    watch.update({ ...details, accusingAt: 700 }, honest);
    expect(tagsAt(710)).toEqual(["", "", "", "!!"]);
    // Once the time is up, they stay where they are.
    expect(tagsAt(899)).toEqual(["", "", "", "!!"]);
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

  test("no arrow and no number tells anything about anybody", () => {
    const pages = [
      honest,
      { ...honest, isMole: true },
      { ...honest, crack: { gate: 1, side: 1 } as const },
      undefined,
    ];
    for (const secrets of pages) {
      const round = minigame.start({ ...details, gates: [] }, 4, secrets);
      // It would tell whoever sits next to them what this player sees.
      expect(round.findTarget).toBeUndefined();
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
