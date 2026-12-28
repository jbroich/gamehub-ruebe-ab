import { expect, test } from "vitest";
import {
  knife,
  OnionWatch,
} from "../../src/client/minigames/onion-tears/onion-watch.ts";
import { createOnionTearsSounds } from "../../src/client/minigames/onion-tears/sounds.ts";
import {
  createOnionTearsPawns,
  type Ending,
  type OnionResult,
  type OnionTearsDetails,
  type OnionTearsPrivateDetails,
  type Pair,
  type Stage,
} from "../../src/shared/minigames/onion-tears.ts";
import { listenToGame } from "./listen-to-game.ts";

const quiet: OnionTearsDetails = {
  opensAt: 1,
  cuts: [22],
  faces: [0, 0],
  log: [],
};

function open(own?: OnionTearsPrivateDetails) {
  const watch = new OnionWatch(quiet, own);
  const show = listenToGame(
    createOnionTearsSounds(watch),
    createOnionTearsPawns(),
    own ? 0 : -1,
  );
  return { watch, show };
}

test("the knife is heard exactly when it comes down", () => {
  const { show } = open();
  const heard: { name: string; step: number }[] = [];
  for (let step = 0.5; step < 40; step += 0.5) {
    heard.push(...show({ step }).names.map((name) => ({ name, step })));
  }
  expect(heard).toEqual([
    { name: "Zwiebeltränen knife falls", step: 22 - knife.fallSteps },
    { name: "Zwiebeltränen cut", step: 22 },
    { name: "Zwiebeltränen knife rises", step: 22 + knife.restSteps },
  ]);
});

/** What is heard once the faces change like this, after the first slice. */
function listenToFaces(
  faces: readonly Pair<Stage>[],
  own?: OnionTearsPrivateDetails,
) {
  const { watch, show } = open(own);
  show({ step: 30 });
  return faces.map((pair, index) => {
    watch.update({ ...quiet, faces: pair }, own);
    return show({ step: 31 + index }).played;
  });
}

test("faces are heard as bad as they look", () => {
  const steps = listenToFaces([
    [1, 0],
    [2, 0],
    [2, 3],
    [2, 3],
    [2, 0],
  ]);
  expect(steps.map((played) => played.map(({ name }) => name))).toEqual([
    ["Zwiebeltränen sniff"],
    ["Zwiebeltränen snivel"],
    ["Zwiebeltränen whimper"],
    [],
    ["Zwiebeltränen relief"],
  ]);
});

test("nobody hears how bad it really is for somebody, or how good they are", () => {
  const faces: Pair<Stage>[] = [
    [0, 0],
    [0, 1],
    [1, 1],
  ];
  const known = listenToFaces(faces);
  for (const grip of ["NONE", "CLEAN", "MISSED"] as const) {
    for (const burn of [0, 0.5, 0.97]) {
      expect(listenToFaces(faces, { burn, grip })).toEqual(known);
    }
  }
});

test.each<[Pair<Ending>, string[], string[]]>([
  [["HELD", "CLOSED"], ["Zwiebeltränen eyes shut", "Zwiebeltränen tissue"], []],
  [
    ["CRIED", "HELD"],
    ["Zwiebeltränen bawling", "Zwiebeltränen tissue", "Zwiebeltränen tissue"],
    ["Zwiebeltränen fountain"],
  ],
])("the end is heard when everybody sees it: %o", (endings, names, loops) => {
  const { watch, show } = open();
  show({ step: 39, seenStep: 33 });
  const result: OnionResult = {
    step: 40,
    endings,
    cuts: [22],
    faces: [0, 0],
  };
  watch.update({ opensAt: 79, cuts: [100], faces: [0, 0], log: [result] });
  const before = show({ step: 45, seenStep: 39 });
  expect([...before.names, ...before.loops]).toEqual([]);
  const end = show({ step: 46, seenStep: 40 });
  expect(end.names).toEqual(names);
  expect(end.loops).toEqual(loops);
  expect(show({ step: 47, seenStep: 41 }).names).toEqual([]);
});

test("a new onion is no reason to sniff", () => {
  const { watch, show } = open();
  const result: OnionResult = {
    step: 40,
    endings: ["HELD", "CLOSED"],
    cuts: [22],
    faces: [2, 1],
  };
  watch.update({ opensAt: 79, cuts: [100], faces: [0, 1], log: [result] });
  show({ step: 60, seenStep: 54 });
  expect(show({ step: 90, seenStep: 84 }).names).toEqual([]);
});
