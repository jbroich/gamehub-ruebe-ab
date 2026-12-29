import { describe, expect, test } from "vitest";
import { askPlayer, findWalkEnds } from "../src/client/decisions.ts";
import { itemTexts } from "../src/client/items.ts";
import { findRoute } from "../src/client/scene/board/cart.ts";
import { findOffer } from "../src/client/offers.ts";
import {
  type BoardView,
  type Decision,
  decisionKinds,
  itemKinds,
} from "../src/shared/board.ts";
import { district } from "../src/shared/map.ts";
import type { PlayerView } from "../src/shared/messages.ts";

const players: PlayerView[] = ["Mia", "Jonas"].map((name, figure) => ({
  name,
  figure,
  bot: false,
  host: figure === 0,
  you: figure === 0,
  joined: true,
  present: true,
}));

const board: BoardView = {
  you: 0,
  round: 2,
  rounds: 8,
  tempo: "BRISK",
  phase: "ROLL",
  order: [0, 1],
  turn: { figure: 0, stepsLeft: 0 },
  figures: [
    { pad: 5, cash: 12, items: ["CROWBAR"] },
    { pad: 17, cash: 9 },
  ],
  turfs: [{ pad: 7, owner: 1, takeoverPrice: 12 }],
};

const ask = (kind: Decision["kind"], options: Decision["options"]) =>
  askPlayer({ kind, options, fallback: "PASS" }, board, players);

describe("an item", () => {
  test("is explained in at most six words", () => {
    for (const { effect } of Object.values(itemTexts)) {
      expect(effect.split(" ").length).toBeLessThanOrEqual(6);
    }
  });

  test("has its price, its effect and its picture at the kiosk", () => {
    const { options } = ask("KIOSK", [itemKinds.indexOf("GLUE"), "PASS"]);
    expect(options).toEqual([
      {
        choice: itemKinds.indexOf("GLUE"),
        label: "Kleister, 2\u00a0Kohle",
        detail: itemTexts.GLUE.effect,
        item: "GLUE",
      },
      { choice: "PASS", label: "Nur gucken" },
    ]);
  });

  test("names the price a crowbar leaves over for the hand cart", () => {
    expect(ask("HAND_CART", [7, 19, "PASS"]).options).toMatchObject([
      { detail: "gehört Jonas, 8 Kohle" },
      { detail: "frei, 8 Kohle" },
      { label: "Doch nicht" },
    ]);
  });

  test("tells where glue would make somebody step", () => {
    expect(ask("GLUE", [1, "PASS"]).options[0]).toMatchObject({
      label: "Jonas",
      detail: "latscht dann auf: Kohle",
    });
  });
});

test("a walk ends at the soap, and says so", () => {
  const next = district[5]?.next[0]?.to ?? 0;
  const describeDie = (soaps?: number[]) =>
    askPlayer(
      { kind: "DIE", options: [3], fallback: 3 },
      { ...board, ...(soaps && { soaps }) },
      players,
    ).options[0]?.detail;
  expect(describeDie()).not.toContain("Seife");
  expect(describeDie([next])).toContain("(Seife!)");
  // What lies below the own feet is no trouble for the own walk.
  expect(describeDie([5])).toBe(describeDie());
  expect(findWalkEnds(5, 3, [next])).toEqual([next]);
  expect(findWalkEnds(5, 3, [5])).toEqual(findWalkEnds(5, 3));
});

test("whoever waits always knows what for", () => {
  const titles = decisionKinds.map((kind) => {
    const othersDecision = {
      figure: 1,
      kind,
      options: ["PASS"] as const,
      fallback: "PASS" as const,
      remainingMs: 1000,
    };
    return findOffer({ ...board, othersDecision }, players)?.title;
  });
  expect(new Set(titles).size).toBe(decisionKinds.length);
});

test("the cart only takes ways that exist, and the shortest one", () => {
  const route = findRoute(5, 99);
  expect(route).toEqual([5, 6, 97, 98, 99]);
  for (const [index, pad] of route.slice(1).entries()) {
    const ways = district[route[index] ?? -1]?.next.map(({ to }) => to);
    expect(ways).toContain(pad);
  }
});
