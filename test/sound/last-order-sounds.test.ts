import { expect, test } from "vitest";
import { createLastOrderSounds } from "../../src/client/minigames/last-order/sounds.ts";
import {
  bellStep,
  createLastOrderPawns,
  type Deed,
  lastOrder,
  type LastOrderDetails,
} from "../../src/shared/minigames/last-order.ts";
import { listenToGame } from "./listen-to-game.ts";

const quiet: LastOrderDetails = {
  figureCount: 3,
  orders: [
    [0, 1, 2],
    [1, 2, 3],
    [2, 3, 4],
  ],
  served: [[], [1], []],
  carried: [null, null, null],
  thefts: [null, null, null],
  points: [0, 0, 0],
  lidUntil: [0, 0, 0],
  loose: [],
  deeds: [],
};

function open(first: Partial<LastOrderDetails> = {}) {
  let details: LastOrderDetails = { ...quiet, ...first };
  const pawns = createLastOrderPawns(3);
  const show = listenToGame(
    createLastOrderSounds(() => details, 3),
    pawns,
  );
  show({ step: 100 });
  /** What is heard once these news have arrived, and once more after that. */
  return (step: number, news: Partial<LastOrderDetails> = {}) => {
    details = { ...details, ...news };
    const { names } = show({ step });
    return names.map((name) => name.replace("Letzte Bestellung ", ""));
  };
}

const deed: Deed = { id: 0, step: 101, what: "TAKE", by: 0, kind: 1 };

test("everything that changes hands is heard once", () => {
  const learn = open();
  expect(learn(101, { deeds: [deed] })).toEqual(["grab"]);
  expect(learn(102)).toEqual([]);
  const theft: Deed = { ...deed, id: 1, step: 103, what: "STEAL", victim: 1 };
  expect(learn(103, { deeds: [deed, theft] })).toEqual(["theft"]);
  const bring: Deed = { ...deed, id: 2, step: 104, what: "BRING" };
  const finish: Deed = { ...deed, id: 3, step: 104, what: "FINISH", points: 1 };
  const deeds = [theft, bring, finish];
  expect(learn(104, { deeds })).toEqual(["delivery", "served"]);
  expect(learn(105)).toEqual([]);
});

test("what falls is heard when it lands", () => {
  const learn = open();
  const lost = { id: 1, kind: 1, step: 101, from: { x: 0, z: 0 }, x: 1, z: 0 };
  expect(learn(101, { loose: [lost] })).toEqual([]);
  const landsAt = 101 + lastOrder.landingSteps;
  expect(learn(landsAt - 1)).toEqual([]);
  expect(learn(landsAt)).toEqual(["on the floor"]);
  expect(learn(landsAt + 1)).toEqual([]);
});

test("nobody hears what is long over", () => {
  const learn = open();
  expect(learn(200, { deeds: [deed] })).toEqual([]);
});

test("the large bell rings once", () => {
  const learn = open();
  learn(bellStep - 1);
  expect(learn(bellStep)).toEqual(["the bell"]);
  expect(learn(bellStep + 1)).toEqual([]);
});
