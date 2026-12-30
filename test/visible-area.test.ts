import { expect, test } from "vitest";
import { type Area, findCuts } from "../src/client/touch/visible-area.ts";

const page: Area = { top: 0, left: 0, right: 800, bottom: 360 };
const nothing = { top: 0, right: 0, bottom: 0, left: 0 };

test("nothing is missing where everybody sees the whole page", () => {
  expect(findCuts(page, [])).toEqual(nothing);
  expect(findCuts(page, [page, page])).toEqual(nothing);
});

test("a bar below the page is cut off, whoever notices it", () => {
  const seen = { ...page, bottom: 304 };
  expect(findCuts(page, [seen])).toEqual({ ...nothing, bottom: 56 });
  expect(findCuts(page, [page, seen])).toEqual({ ...nothing, bottom: 56 });
});

test("every side has its own edge", () => {
  const app = { top: 40, left: 0, right: 790, bottom: 360 };
  const bar = { top: 0, left: 24, right: 800, bottom: 340 };
  expect(findCuts(page, [app, bar])).toEqual({
    top: 40,
    left: 24,
    right: 10,
    bottom: 20,
  });
});

test("an app that is just being closed does not squeeze the game", () => {
  expect(findCuts(page, [{ ...page, bottom: 90 }])).toEqual(nothing);
});

test("a window that is larger than the page does not stretch it", () => {
  expect(findCuts(page, [{ ...page, bottom: 420 }])).toEqual(nothing);
});
