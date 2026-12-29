import { expect, test } from "vitest";
import { rules } from "../src/shared/board.ts";
import { findPrizes, limitPrizes } from "../src/shared/prizes.ts";

const amountsOf = (prizes: Map<number, number>) => Object.fromEntries(prizes);

test("everybody gets less than whoever was better", () => {
  const prizes = findPrizes("MINIGAME", [[3], [0], [2], [1]], false);
  expect(amountsOf(prizes)).toEqual({ 3: 8, 0: 4, 2: 2, 1: 1 });
});

test("whoever is equal gets the same, and the place behind stays empty", () => {
  const prizes = findPrizes("MINIGAME", [[0, 1], [2], [3]], false);
  expect(amountsOf(prizes)).toEqual({ 0: 8, 1: 8, 2: 2, 3: 1 });
});

test("a team shares its result, and a draw is worth the average", () => {
  const won = findPrizes("STEW", [[1], [0, 2, 3]], true);
  expect(amountsOf(won)).toEqual({ 1: 5, 0: 1, 2: 1, 3: 1 });
  const drawn = findPrizes("STEW", [[0, 1, 2, 3]], true);
  expect(amountsOf(drawn)).toEqual({ 0: 3, 1: 3, 2: 3, 3: 3 });
});

test("in a duel, the loser pays the winner", () => {
  const won = findPrizes("DUEL", [[4], [2]], false);
  expect(amountsOf(won)).toEqual({ 4: rules.duelStake, 2: -rules.duelStake });
  const drawn = findPrizes("DUEL", [[4, 2]], false);
  expect(amountsOf(drawn)).toEqual({ 4: 0, 2: 0 });
});

test("whoever loses a duel cannot pay more than they have", () => {
  const cash = [2, 20];
  const findCash = (position: number) => cash[position] ?? 0;
  expect(limitPrizes([-3, 3], findCash)).toEqual([-2, 2]);
  expect(limitPrizes([3, -3], findCash)).toEqual([3, -3]);
  expect(limitPrizes([-3, 3], () => 0)).toEqual([0, 0]);
  // Everything else comes from the market, which can always pay.
  expect(limitPrizes([10, 6], () => 0)).toEqual([10, 6]);
});
