import { expect, test } from "vitest";
import { fallSteps } from "../../src/client/minigames/kresse-says/show.ts";
import { createKresseSaysSounds } from "../../src/client/minigames/kresse-says/sounds.ts";
import {
  createKressePawns,
  type KresseSaysDetails,
  type Order,
} from "../../src/shared/minigames/kresse-says.ts";
import { listenToGame } from "./listen-to-game.ts";

const order: Order = { from: 20, word: "ZACK", command: "LEFT", shownAt: 40 };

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
    "20 megaphone on",
    "40 Kresse sagt sign",
    "40 Kresse sagt zack",
    "70 Kresse sagt bucket",
    `${70 + fallSteps} Kresse sagt compost`,
  ]);
});

test("without a word, she only mumbles", () => {
  const { word, ...silent } = order;
  expect(word).toBeDefined();
  const heard = listenTo(silent);
  expect(heard).not.toContain("40 Kresse sagt zack");
  expect(heard).toContain("40 megaphone e");
});

test("nobody hears whether the word is the right one", () => {
  expect(listenTo({ ...order, word: "ZICK" })).toEqual(listenTo(order));
});
