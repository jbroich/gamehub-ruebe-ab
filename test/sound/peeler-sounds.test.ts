import { expect, test } from "vitest";
import { createPeelerSounds } from "../../src/client/minigames/peeler/sounds.ts";
import {
  createPeelerPawns,
  peeler,
  type PeelerDetails,
  type PeelerResult,
  type RollerMove,
} from "../../src/shared/minigames/peeler.ts";
import { stepsPerSecond, type Pawn } from "../../src/shared/movement.ts";
import { listenToGame } from "./listen-to-game.ts";

const { strikeSpeed, feint } = peeler;
const start: RollerMove = { step: 1, height: 1, speed: 0 };
const rushAt = 60;
const rush: RollerMove = { step: rushAt, height: 1, speed: -strikeSpeed };
/** The shortest one there is, which is the hardest one to tell. */
const turnsAt = rushAt + feint.least;
const recovery: RollerMove = {
  step: turnsAt,
  height: 1 - feint.least * strikeSpeed,
  speed: strikeSpeed / 3,
};
const impact = rushAt + 1 / strikeSpeed;

function open(moves: RollerMove[], more: Partial<PeelerDetails> = {}) {
  const details: PeelerDetails = {
    figureCount: 3,
    rounds: [{ from: 1 }],
    moves,
    results: [],
    ...more,
  };
  return listenToGame(
    createPeelerSounds(() => details),
    createPeelerPawns(3),
  );
}

/** Two frames for every step, on a page that knows all of the moves already. */
function listenTo(
  show: ReturnType<typeof open>,
  [from, until]: readonly [number, number],
  pawnsAt?: (seenStep: number) => Pawn[],
) {
  const heard: { name: string; seenStep: number }[] = [];
  const loops: ReturnType<typeof show>["kept"] = [];
  for (let seenStep = from; seenStep <= until; seenStep += 0.5) {
    const step = seenStep + 6;
    const pawns = pawnsAt && { pawns: pawnsAt(seenStep) };
    const moment = show({ step, seenStep, ...pawns });
    heard.push(...moment.names.map((name) => ({ name, seenStep })));
    loops.push(...moment.kept);
  }
  return { heard, loops };
}

test("a feint sounds like a blow until everybody can see that it is none", () => {
  const strike = listenTo(open([start, rush]), [40, turnsAt]);
  const trick = listenTo(open([start, rush, recovery]), [40, turnsAt]);
  expect(trick).toEqual(strike);
  expect(strike.heard).toContainEqual({
    name: "Schälmaschine whirr",
    seenStep: rushAt,
  });
});

test("a rattling is heard once, whatever comes after it", () => {
  const alarm: RollerMove = {
    step: rushAt - peeler.alarm,
    height: 1,
    speed: 0,
    isAlarm: true,
  };
  const { heard } = listenTo(open([start, alarm, rush]), [40, turnsAt]);
  const rattles = heard.filter(({ name }) => name === "Schälmaschine rattle");
  expect(rattles.map(({ seenStep }) => seenStep)).toEqual([alarm.step]);
});

test("the whirr of a feint is over before the shortest feint is", () => {
  const { designs } = createPeelerSounds(() => {
    throw new Error("Nobody asks for this");
  });
  const whirr = designs.find(({ name }) => name === "Schälmaschine whirr");
  // The last bit of a design is always silent.
  const seconds = (whirr?.seconds ?? Infinity) - 0.02;
  expect(seconds).toBeLessThanOrEqual(feint.least / stepsPerSecond);
});

test("nothing is heard before the roller moves on the screen", () => {
  const { heard } = listenTo(open([start, rush]), [10, rushAt - 0.5]);
  const names = new Set(heard.map(({ name }) => name));
  expect([...names]).toEqual(["Schälmaschine lamp"]);
});

test("the machine hums faster when the roller does", () => {
  const { loops } = listenTo(open([start, rush]), [rushAt - 5, rushAt + 5]);
  const pitches = loops.map(({ options }) => options.pitch ?? 0);
  expect(new Set(loops.map(({ name }) => name))).toEqual(
    new Set(["Schälmaschine roller"]),
  );
  expect(pitches[0]).toBe(1);
  expect(pitches.at(-1)).toBeGreaterThan(1.8);
});

test("whoever is too late gets peeled, and everybody else a surprise", () => {
  const result: PeelerResult = { gains: [0, 6, 14], peeled: [0], bravest: [2] };
  const endsAt = Math.ceil(impact) + 4;
  const show = open([start, rush], {
    rounds: [{ from: 1, endsAt }],
    results: [result],
  });
  const pawns = createPeelerPawns(3).map((pawn, position) =>
    position === 0 ? pawn : { ...pawn, freeSteps: 1 },
  );
  const { heard } = listenTo(show, [rushAt, endsAt + 30], () => pawns);
  const stepsOf = (name: string) =>
    heard.filter((one) => one.name === name).map(({ seenStep }) => seenStep);
  expect(stepsOf("Schälmaschine hand")).toEqual([rushAt, rushAt]);
  expect(stepsOf("Schälmaschine blow")).toEqual([Math.ceil(impact)]);
  expect(stepsOf("Schälmaschine peel")).toEqual([Math.ceil(impact)]);
  expect(stepsOf("cash is caught")).toEqual([endsAt, endsAt]);
  expect(stepsOf("Schälmaschine double")).toEqual([endsAt]);
});
