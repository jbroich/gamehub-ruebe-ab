import { expect, test } from "vitest";
import { createRiggedScalesSounds } from "../../src/client/minigames/rigged-scales/sounds.ts";
import {
  createScalesPawns,
  type Fault,
  findWeight,
  type GoodsKind,
  readPointer,
  type RiggedScalesDetails,
  type ScalesRound,
} from "../../src/shared/minigames/rigged-scales.ts";
import type { Pawn } from "../../src/shared/movement.ts";
import { listenToGame } from "./listen-to-game.ts";

const plain: ScalesRound = {
  from: 100,
  target: 1000,
  goods: "SAND",
  fault: { kind: "NONE" },
};

function open(round: ScalesRound, own = 0, results = [] as const) {
  let details: RiggedScalesDetails = {
    figureCount: 3,
    rounds: [round],
    results,
  };
  const sounds = createRiggedScalesSounds(() => details);
  const show = listenToGame(sounds, createScalesPawns(3), own);
  return {
    show,
    learn(news: Partial<RiggedScalesDetails>) {
      details = { ...details, ...news };
    },
  };
}

function hold(heldSteps: number, position = 0, freeSteps = 0): Pawn[] {
  return createScalesPawns(3).map((pawn, index) =>
    index === position ? { ...pawn, heldSteps, freeSteps } : pawn,
  );
}

/** Fills the own scale for so long, one step after the other. */
function fill(round: ScalesRound, steps: number) {
  const { show } = open(round);
  show({ step: 160, seenStep: 154, pawns: hold(0) });
  return Array.from({ length: steps }, (_, index) => {
    const step = 161 + index;
    const pawns = hold(index + 1);
    return { ...show({ step, seenStep: step - 6, pawns }), pawn: pawns[0] };
  });
}

test.each<[GoodsKind, string]>([
  ["SAND", "Falsche Waage sand"],
  ["FISH", "Falsche Waage fish"],
  ["SCREWS", "Falsche Waage screws"],
])("%s runs until somebody lets go", (goods, name) => {
  const { show } = open({ ...plain, goods });
  show({ step: 160, seenStep: 154 });
  const first = show({ step: 161, seenStep: 155, pawns: hold(1) });
  expect(first.names).toEqual(["Falsche Waage rope"]);
  expect(first.loops).toEqual([name]);
  const last = show({ step: 180, seenStep: 174, pawns: hold(19, 0, 1) });
  expect(last.names).toEqual(["Falsche Waage valve shuts"]);
  expect(last.loops).toEqual([]);
});

test.each<[Fault, string[]]>([
  [{ kind: "NONE" }, []],
  [{ kind: "STONE", grams: 300 }, ["Falsche Waage stone"]],
  [{ kind: "BALLOON", grams: 300 }, ["Falsche Waage balloon"]],
  [{ kind: "GUM", grams: 250 }, ["Falsche Waage gum"]],
])("a fault is heard once, when everybody sees it: %o", (fault, names) => {
  const { show } = open({ ...plain, fault });
  expect(show({ step: 100, seenStep: 94 }).names).toEqual([]);
  expect(show({ step: 101, seenStep: 95 }).names).toEqual(names);
  expect(show({ step: 102, seenStep: 96 }).names).toEqual([]);
});

test("nobody hears how wrong a scale is, or when it is full", () => {
  const steps = 60;
  const heard = (round: ScalesRound) =>
    fill(round, steps).map(({ played, kept }) => ({ played, kept }));
  const reference = heard(plain);
  expect(heard({ ...plain, fault: { kind: "STONE", grams: 400 } })).toEqual(
    reference,
  );
  expect(heard({ ...plain, fault: { kind: "BALLOON", grams: 100 } })).toEqual(
    reference,
  );
  // Just below what makes it tip over, and far away from it.
  const last = fill(plain, steps).at(-1)?.pawn as Pawn;
  const weight = findWeight(last, { ...plain, target: 9000 }) ?? 0;
  expect(heard({ ...plain, target: weight / 1.2 })).toEqual(
    heard({ ...plain, target: 5000 }),
  );
});

test("the gum lets go exactly when the pointer jumps", () => {
  const round: ScalesRound = { ...plain, fault: { kind: "GUM", grams: 250 } };
  let shown = 0;
  let jumps = 0;
  for (const { names, pawn } of fill(round, 60)) {
    const pointer = readPointer(pawn as Pawn, round);
    const hasJumped = pointer > shown;
    shown = pointer;
    if (hasJumped) jumps++;
    expect(names.includes("Falsche Waage pointer jumps")).toBe(hasJumped);
  }
  expect(jumps).toBeGreaterThan(1);
});

test("too much of it tips over once", () => {
  const round: ScalesRound = { ...plain, target: 700 };
  const names = fill(round, 140).flatMap((moment) => moment.names);
  const tips = names.filter((name) => name === "Falsche Waage tips over");
  expect(tips).toHaveLength(1);
});

test("a scale that others see a bit later does not tip over in a new round", () => {
  const next: ScalesRound = { ...plain, from: 300, target: 700 };
  const { show, learn } = open({ ...plain, target: 1500 }, 0);
  const full = hold(100, 1, 40);
  show({ step: 299, seenStep: 293, pawns: full });
  learn({ rounds: [{ ...plain, target: 1500, endsAt: 230 }, next] });
  expect(show({ step: 302, seenStep: 296, pawns: full }).names).toEqual([]);
  const empty = show({ step: 308, seenStep: 302, pawns: hold(0) });
  expect(empty.names).toEqual([]);
});

test("the bell only rings once every scale has told the truth", () => {
  const { show, learn } = open(plain, 1);
  show({ step: 400, seenStep: 394 });
  learn({
    rounds: [{ ...plain, endsAt: 400 }],
    results: [{ weights: [900, 1000, undefined], winners: [1] }],
  });
  const heard: number[] = [];
  for (let seenStep = 395; seenStep < 450; seenStep++) {
    const { names } = show({ step: seenStep + 6, seenStep });
    if (names.includes("Falsche Waage bell")) heard.push(seenStep);
  }
  expect(heard).toEqual([418]);
});
