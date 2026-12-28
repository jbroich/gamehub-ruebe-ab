import { expect, test } from "vitest";
import { createLastOrderSounds } from "../../src/client/minigames/last-order/sounds.ts";
import {
  bellStep,
  createLastOrderPawns,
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
  plates: [[], [1], []],
  points: [0, 0, 0],
  stock: [2, 2, 2, 2, 2, 2],
  loose: [],
  flights: [],
  services: [],
  isLast: false,
};

function open(first: Partial<LastOrderDetails> = {}) {
  let details: LastOrderDetails = { ...quiet, ...first };
  const pawns = createLastOrderPawns(3);
  const show = listenToGame(
    createLastOrderSounds(() => details),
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

const flight = { id: 0, kind: 1, step: 101, to: 0 } as const;

test("something from a counter is no theft", () => {
  const plates = [[1], [1], []];
  const flights = [{ ...flight, from: { counter: 1 } }];
  const learn = open();
  expect(learn(101, { plates, flights })).toEqual(["grab"]);
  expect(learn(102)).toEqual([]);
  const robbed = open();
  const stolen = [{ ...flight, from: { pawn: 1 } }];
  const news = { plates: [[1], [], []], flights: stolen };
  expect(robbed(101, news)).toEqual(["theft"]);
});

test("what falls is heard when it lands, and when somebody picks it up", () => {
  const learn = open();
  const lost = { id: 1, kind: 1, step: 101, from: { x: 0, z: 0 }, x: 1, z: 0 };
  expect(learn(101, { plates: [[], [], []], loose: [lost] })).toEqual([]);
  const landsAt = 101 + lastOrder.landingSteps;
  expect(learn(landsAt - 1)).toEqual([]);
  expect(learn(landsAt)).toEqual(["on the floor"]);
  expect(learn(landsAt + 1, { plates: [[1], [], []], loose: [] })).toEqual([
    "grab",
  ]);
});

test("a complete order rings once, and once more when it is served", () => {
  const learn = open({ plates: [[0, 1], [1], []] });
  const flights = [{ ...flight, kind: 2, from: { counter: 2 } }];
  expect(learn(101, { plates: [[0, 1, 2], [1], []], flights })).toEqual([
    "grab",
    "complete",
  ]);
  expect(learn(102)).toEqual([]);
  const services = [{ step: 103, by: 0, hatch: 1, points: 1 }];
  expect(learn(103, { plates: [[], [1], []], services })).toEqual(["served"]);
  expect(learn(104)).toEqual([]);
});

test("the large bell only rings for whoever is there", () => {
  const learn = open();
  learn(bellStep - 1);
  const orders = [
    [0, 1, 2],
    [0, 1, 2],
    [0, 1, 2],
  ];
  expect(learn(bellStep, { isLast: true, orders })).toEqual(["the bell"]);
  expect(learn(bellStep + 1)).toEqual([]);
  const late = open();
  late(bellStep + 99);
  expect(late(bellStep + 100, { isLast: true, orders })).toEqual([]);
});
