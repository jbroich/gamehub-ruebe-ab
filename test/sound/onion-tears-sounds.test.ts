import { expect, test } from "vitest";
import {
  knife,
  OnionWatch,
} from "../../src/client/minigames/onion-tears/onion-watch.ts";
import { createOnionTearsSounds } from "../../src/client/minigames/onion-tears/sounds.ts";
import {
  createOnionTearsPawns,
  type OnionTearsDetails,
  type Slice,
} from "../../src/shared/minigames/onion-tears.ts";
import { listenToGame } from "./listen-to-game.ts";

const cut = { opensAt: 1, ringAt: 15, cutAt: 45 };
const quiet: OnionTearsDetails = {
  practiceCount: 0,
  cut,
  closedAt: [-1, -1],
  log: [],
};
const slice: Slice = {
  ...cut,
  step: 50,
  closedAt: [30, 40],
  endings: ["COWARD", "BRAVE"],
  isPractice: false,
};

function open() {
  const watch = new OnionWatch(quiet);
  const pawns = createOnionTearsPawns();
  const show = listenToGame(createOnionTearsSounds(watch), pawns, -1);
  const listen = (seenStep: number) => show({ step: seenStep + 5, seenStep });
  return { watch, listen };
}

test("it counts along with the ring, and then the knife comes", () => {
  const { listen } = open();
  const heard: { name: string; step: number }[] = [];
  for (let step = 0.5; step < 60; step += 0.5) {
    heard.push(...listen(step).names.map((name) => ({ name, step })));
  }
  expect(heard).toEqual([
    { name: "clock", step: 15 },
    { name: "clock", step: 25 },
    { name: "clock", step: 35 },
    { name: "Zwiebeltränen knife falls", step: 45 - knife.fallSteps },
    { name: "Zwiebeltränen cut", step: 45 },
    { name: "Zwiebeltränen knife rises", step: 45 + knife.restSteps },
  ]);
});

/** Without the knife and the ticks. */
function listenToFaces(result: Slice): Record<number, string[]> {
  const { watch, listen } = open();
  const heard: Record<number, string[]> = {};
  for (let step = 1; step < 90; step++) {
    if (step === 28) watch.details = { ...quiet, closedAt: result.closedAt };
    if (step === 48) {
      const next = { opensAt: 100, ringAt: 110, cutAt: 140 };
      watch.details = { ...quiet, cut: next, log: [result] };
    }
    const names = listen(step).names.filter(
      (name) => !/clock|knife|cut/.test(name),
    );
    if (names.length > 0) heard[step] = names;
  }
  return heard;
}

test("everybody hears who closes their eyes, and how they open them again", () => {
  expect(listenToFaces(slice)).toEqual({
    30: ["Zwiebeltränen eyes shut"],
    40: ["Zwiebeltränen eyes shut"],
    66: ["Zwiebeltränen snivel", "Zwiebeltränen relief"],
  });
});

test("whoever is too late cries as soon as everybody sees it", () => {
  const late: Slice = {
    ...slice,
    closedAt: [-1, 40],
    endings: ["LATE", "BRAVE"],
  };
  const heard = listenToFaces(late);
  expect(heard[50]).toEqual(["Zwiebeltränen bawling"]);
  expect(heard[49]).toBeUndefined();
});
