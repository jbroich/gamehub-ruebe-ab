import { expect, test } from "vitest";
import { findLeaders } from "../src/client/Standings.tsx";
import type { BoardView } from "../src/shared/board.ts";

const withCash = (...cash: number[]) =>
  cash.map((one) => ({ pad: 0, cash: one })) as BoardView["figures"];
const turf = (owner: number, isExtended = false) =>
  ({
    pad: 1,
    owner,
    takeoverPrice: 12,
    ...(isExtended && { isExtended }),
  }) as BoardView["turfs"][number];

test("nobody leads without a turf, however rich they are", () => {
  expect(findLeaders({ figures: withCash(50, 1), turfs: [] })).toEqual([]);
});

test("turfs count first, and a watchtower counts twice", () => {
  const figures = withCash(0, 90, 90);
  const turfs = [turf(0, true), turf(1)];
  expect(findLeaders({ figures, turfs })).toEqual([0]);
});

test("nobody leads as long as all of them are equal", () => {
  const figures = withCash(10, 10);
  expect(findLeaders({ figures, turfs: [turf(0), turf(1)] })).toEqual([]);
});

test("cash decides between equal turfs, and equal ones lead together", () => {
  const turfs = [turf(0), turf(1), turf(2)];
  expect(findLeaders({ figures: withCash(5, 9, 5), turfs })).toEqual([1]);
  expect(findLeaders({ figures: withCash(9, 9, 5), turfs })).toEqual([0, 1]);
});
