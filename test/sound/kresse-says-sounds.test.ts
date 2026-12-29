import { expect, test } from "vitest";
import { fallSteps } from "../../src/client/minigames/kresse-says/show.ts";
import { createKresseSaysSounds } from "../../src/client/minigames/kresse-says/sounds.ts";
import {
  createKressePawns,
  type KresseSaysDetails,
  type Order,
} from "../../src/shared/minigames/kresse-says.ts";
import { listenToGame } from "./listen-to-game.ts";

const order: Order = { from: 20, hasZack: true, command: "LEFT", shownAt: 40 };

/** On a page that knows all of this already, however far it is. */
function listenTo(order: Order, results: KresseSaysDetails["results"] = []) {
  const details = { figureCount: 3, orders: [order], results };
  const show = listenToGame(
    createKresseSaysSounds(() => details),
    createKressePawns(3),
  );
  const heard: string[] = [];
  for (let seenStep = 1; seenStep <= 100; seenStep++) {
    const { names } = show({ step: seenStep + 6, seenStep });
    heard.push(...names.map((name) => `${seenStep} ${name}`));
  }
  return heard;
}

test("everything sounds when it is to be seen, and not before", () => {
  const verdicts = ["FIRST", "LATE", "RIGHT"] as const;
  const heard = listenTo({ ...order, endsAt: 70 }, [
    { verdicts, scores: [2, 0, 1] },
  ]);
  expect(heard).toEqual([
    "20 Kresse sagt zack",
    "40 Kresse sagt sign",
    "40 megaphone i",
    "70 Kresse sagt bucket",
    `${70 + fallSteps} Kresse sagt compost`,
  ]);
});

test("without a Zack, she only mumbles", () => {
  const heard = listenTo({ ...order, hasZack: false });
  expect(heard).not.toContain("20 Kresse sagt zack");
  expect(heard.slice(0, 2)).toEqual(["20 megaphone on", "20 megaphone e"]);
});

test("a bluff sounds like the real thing until nothing comes", () => {
  const isEarly = (one: string) => Number(one.split(" ")[0]) < 40;
  const bluff = listenTo({ from: 20, hasZack: true, endsAt: 80 });
  expect(bluff.filter(isEarly)).toEqual(listenTo(order).filter(isEarly));
  expect(bluff).toHaveLength(1);
});
