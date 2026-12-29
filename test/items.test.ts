import { describe, expect, test } from "vitest";
import { Board } from "../src/server/board.ts";
import {
  type AwardKind,
  type BoardEvent,
  type BoardMap,
  type Choice,
  type DecisionKind,
  type ItemKind,
  itemKinds,
  rules,
  tollOf,
  watchMs,
} from "../src/shared/board.ts";
import type { PadKind } from "../src/shared/map.ts";

type Answer = (options: readonly Choice[]) => Choice;

/** Pads in a circle. Nobody is trapped, so all are in the same area. */
function createMap(kinds: readonly PadKind[]): BoardMap {
  return {
    pads: kinds.map((kind, pad) => ({
      x: pad,
      y: 0,
      z: 0,
      kind,
      area: "MARKET",
      next: [{ to: (pad + 1) % kinds.length }],
    })),
    startPad: 0,
    homes: [],
    trapTargets: [],
  };
}

/**
 * Two figures, whose dice always show the same numbers. Whatever nobody has an
 * answer for is refused, and everybody shares the first place.
 */
function startBoard(
  pads: readonly PadKind[],
  { dice = [1, 1], rounds = 8 }: { dice?: number[]; rounds?: 5 | 8 | 12 } = {},
) {
  let draws = 0;
  const board = new Board({
    figureCount: 2,
    rounds,
    // The kiosk draws as well, and always takes the first items away.
    random: () => ((dice[draws++ % dice.length] ?? 1) - 0.5) / 6,
    now: 0,
    map: createMap(pads),
  });
  const events: BoardEvent[] = [];
  const asked: { figure: number; kind: DecisionKind; options: Choice[] }[] = [];
  let now = 0;
  const answers = new Map<string, Answer>();

  function pass() {
    board.advance((now += 100));
    for (const figure of [0, 1]) {
      const decision = board.decisionOf(figure);
      if (!decision) continue;
      const { kind, options, fallback } = decision;
      asked.push({ figure, kind, options: [...options] });
      const answer = answers.get(`${figure} ${kind}`) ?? answers.get(kind);
      const choice = answer?.(options) ?? (kind === "DIE" ? fallback : "PASS");
      expect(board.decide(figure, kind, choice)).toBe(true);
    }
    if (board.requestedGame) board.finishGame([[0, 1]]);
    events.push(...board.takeEvents());
  }

  return {
    board,
    events,
    asked,
    answers,
    view: () => board.viewFor(0),
    /** Lets time pass until something happens for the nth time. */
    until: (type: BoardEvent["type"], count = 1) => {
      for (let tries = 0; tries < 20_000; tries++) {
        const found = events.filter((event) => event.type === type);
        const event = found[count - 1];
        if (event) return event;
        pass();
      }
      throw new Error(`${type} never happens`);
    },
  };
}

const pick = (item: ItemKind): Answer => {
  const option = itemKinds.indexOf(item);
  return (options) => (options.includes(option) ? option : "PASS");
};
const takeFirst: Answer = ([option = "PASS"]) => option;

describe("the kiosk", () => {
  test("sells to whoever walks past, and they walk on", () => {
    const { answers, until, view, asked } = startBoard(
      ["CASH", "KIOSK", "CASH", "CASH"],
      { dice: [6, 6] },
    );
    answers.set("0 KIOSK", takeFirst);
    const bought = until("ITEM_BOUGHT");
    expect(bought).toMatchObject({ figure: 0, pad: 1 });
    const { options } = asked.find(({ kind }) => kind === "KIOSK") ?? {};
    expect(options).toHaveLength(rules.itemsOnOffer + 1);
    const { cash, items } = view().figures[0] ?? {};
    const [item = "GLUE"] = items ?? [];
    expect(items).toHaveLength(1);
    expect(cash).toBe(rules.startCash - rules.itemPrices[item]);
    expect(until("CASH_FOUND")).toMatchObject({ figure: 0, pad: 2 });
  });

  test("lets nobody carry more than two, and nothing twice", () => {
    const { answers, until, view } = startBoard(["CASH", "KIOSK"], {
      dice: [1, 1],
      rounds: 12,
    });
    answers.set("KIOSK", takeFirst);
    until("KIOSK_USELESS");
    until("MINIGAME_STARTED", 8);
    for (const { items = [] } of view().figures) {
      expect(new Set(items).size).toBe(rules.mostItems);
    }
  });

  test("says why there is nothing to buy", () => {
    const { answers, until } = startBoard(["KIOSK", "KIOSK"], { rounds: 5 });
    answers.set("KIOSK", takeFirst);
    expect(until("KIOSK_USELESS")).toMatchObject({ reason: "HANDS_FULL" });
    const closed = startBoard(["KIOSK", "KIOSK"], { rounds: 5 });
    expect(closed.until("KIOSK_USELESS")).toMatchObject({ reason: "CLOSED" });
    expect(closed.view().round).toBe(5);
    expect(closed.until("PASSED")).toMatchObject({ kind: "KIOSK" });
  });
});

describe("an item", () => {
  /** Figure 0 buys it in the first round, and then does what `on` says. */
  function startWith(
    item: ItemKind,
    pads: readonly PadKind[],
    options: Parameters<typeof startBoard>[1] = {},
  ) {
    // Whatever the kiosk takes away depends on the dice, so try some.
    for (const extra of [[], [1], [6], [3], [6, 1], [1, 6], [6, 6]]) {
      const dice = [...(options.dice ?? [1, 1]), ...extra];
      const game = startBoard(pads, { rounds: 12, ...options, dice });
      game.answers.set("0 KIOSK", pick(item));
      game.answers.set("0 ITEM", pick(item));
      try {
        game.until("ITEM_BOUGHT");
      } catch {
        continue;
      }
      return game;
    }
    throw new Error(`Nobody ever sells ${item}`);
  }

  test("is asked for before the dice, and may be kept", () => {
    const { answers, asked, until, view } = startWith("THIRD_DIE", [
      "KIOSK",
      "KIOSK",
    ]);
    answers.delete("0 ITEM");
    answers.delete("0 KIOSK");
    until("TURN_STARTED", 6);
    expect(asked.some(({ kind }) => kind === "ITEM")).toBe(true);
    expect(view().figures[0]?.items).toEqual(["THIRD_DIE"]);
  });

  test("brings a third die, once", () => {
    const { events, until, view } = startWith("THIRD_DIE", ["KIOSK", "KIOSK"]);
    until("THIRD_DIE_USED");
    const index = events.findIndex(({ type }) => type === "THIRD_DIE_USED");
    until("ROLLED", events.filter(({ type }) => type === "ROLLED").length + 3);
    const [own, other] = events
      .slice(index)
      .filter((event) => event.type === "ROLLED");
    expect(own).toMatchObject({ figure: 0 });
    expect(own?.dice).toHaveLength(3);
    expect(other?.dice).toHaveLength(2);
    expect(view().figures[0]?.items ?? []).not.toContain("GLUE");
  });

  test("locks a turf for a few rounds, with a higher toll", () => {
    const game = startWith("PADLOCK", ["TURF", "KIOSK", "TURF"], {
      dice: [1, 1],
    });
    const { answers, events, until, view } = game;
    answers.set("0 TURF", takeFirst);
    answers.set("0 PADLOCK", takeFirst);
    const locked = until("TURF_LOCKED");
    if (locked.type !== "TURF_LOCKED") throw new Error("That is no padlock");
    // Otherwise, it would soon hang there again.
    answers.delete("0 PADLOCK");
    const { round, turfs } = view();
    expect(locked.until).toBe(round + rules.padlockRounds - 1);
    expect(turfs.find(({ pad }) => pad === locked.pad)?.lockedUntil).toBe(
      locked.until,
    );
    until("ROUND_STARTED", locked.until + 1);
    expect(view().turfs.some(({ lockedUntil }) => lockedUntil)).toBe(false);
    const tolls = events.flatMap((event) =>
      event.type === "TOLL_PAID" ? event.amount : [],
    );
    expect(tolls).toContain(rules.lockedToll);
    expect(tolls).toContain(rules.toll);
  });

  test("keeps others away for as long as it holds", () => {
    const { answers, events, until } = startWith("PADLOCK", [
      "TURF",
      "KIOSK",
      "TURF",
    ]);
    answers.set("TURF", takeFirst);
    answers.set("0 PADLOCK", takeFirst);
    const barred = until("TURF_BARRED");
    expect(barred).toMatchObject({ figure: 1, owner: 0 });
    // It ends the turn, so there was no question about the turf.
    expect(events.at(-1)?.type).toBe("TURF_BARRED");
  });

  test("breaks a lock and saves the surcharge", () => {
    const game = startWith("CROWBAR", ["TURF", "KIOSK", "TURF"]);
    const { answers, asked, events, until } = game;
    // Figure 1 owns everything before figure 0 may take something.
    answers.set("1 TURF", takeFirst);
    until("TURF_CLAIMED", 2);
    answers.set("0 TURF", takeFirst);
    const used = until("CROWBAR_USED");
    expect(used).toMatchObject({ figure: 0, saved: rules.takeoverSurcharge });
    // The toll is a part of the price, as always.
    expect(until("TURF_TAKEN_OVER")).toMatchObject({
      price: rules.turfPrice - rules.toll,
    });
    // Nobody is ever asked about it before the dice.
    expect(asked.some(({ kind }) => kind === "ITEM")).toBe(false);
    expect(events.at(-1)?.type).toBe("TURF_TAKEN_OVER");
  });

  test("carries somebody to a turf without any dice or toll", () => {
    const pads: PadKind[] = ["CASH", "KIOSK", "CASH", "CASH", "TURF"];
    pads.push("CASH", "TURF", "CASH");
    const { answers, asked, events, until, view } = startWith(
      "HAND_CART",
      pads,
    );
    answers.set("0 HAND_CART", (options) => options.at(-2) ?? "PASS");
    answers.set("0 TURF", takeFirst);
    until("CART_RIDDEN");
    const rides = asked.find(({ kind }) => kind === "HAND_CART");
    expect(rides?.options).toEqual([4, 6, "PASS"]);
    expect(view().figures[0]?.pad).toBe(6);
    expect(until("TURF_CLAIMED")).toMatchObject({ figure: 0, pad: 6 });
    const start = events.findLastIndex(({ type }) => type === "TURN_STARTED");
    expect(events.slice(start).map(({ type }) => type)).toEqual([
      "TURN_STARTED",
      "DECIDED",
      "DECIDED",
      "CART_RIDDEN",
      "DECIDED",
      "TURF_CLAIMED",
    ]);
  });

  test("glues somebody, who then takes a single step", () => {
    const { answers, events, until, view } = startWith("GLUE", [
      "CASH",
      "KIOSK",
      "CASH",
      "CASH",
    ]);
    answers.set("0 GLUE", takeFirst);
    expect(until("GLUE_SPILLED")).toMatchObject({ figure: 0, other: 1 });
    expect(view().figures[1]?.isStuck).toBe(true);
    until("GLUE_FELT");
    expect(view().figures[1]?.isStuck).toBeUndefined();
    expect(view().turn).toMatchObject({ figure: 1, stepsLeft: 1 });
    const felt = events.length;
    until("CASH_FOUND", events.filter(isCash).length + 1);
    expect(events.slice(felt).map(({ type }) => type)).toEqual([
      "STEPPED",
      "CASH_FOUND",
    ]);
  });
});

const isCash = ({ type }: BoardEvent) => type === "CASH_FOUND";

describe("a watchtower", () => {
  const pads: PadKind[] = ["CASH", "TURF", "CASH"];
  /** Figure 0 has one, and nobody else has anything. */
  function build(kinds = pads) {
    const game = startBoard(kinds, { rounds: 12 });
    game.answers.set("0 TURF", takeFirst);
    game.answers.set("0 EXTEND", takeFirst);
    const { pad } = game.until("TURF_EXTENDED") as { pad: number };
    game.answers.delete("0 TURF");
    game.answers.set("EXTEND", takeFirst);
    return { ...game, pad };
  }

  test("goes to whoever takes the turf over, and is never built twice", () => {
    const { answers, asked, events, until, view, pad } = build();
    answers.set("1 TURF", takeFirst);
    // All that was paid for it and 4 on top, but not the toll once more.
    expect(until("TURF_TAKEN_OVER")).toMatchObject({
      price: 22 - 4,
      isExtended: true,
    });
    expect(view().turfs).toEqual([
      { pad, owner: 1, takeoverPrice: 26, isExtended: true },
    ]);
    asked.length = 0;
    until("ROUND_STARTED", view().round + 2);
    expect(asked.some(({ kind }) => kind === "EXTEND")).toBe(false);
    const built = events.filter(({ type }) => type === "TURF_EXTENDED");
    expect(built).toHaveLength(1);
  });

  test("doubles the toll of a padlock, and a crowbar gets both", () => {
    const toll = { isExtended: true, lockedUntil: 3 };
    expect(tollOf({})).toBe(2);
    expect(tollOf({ isExtended: true })).toBe(4);
    expect(tollOf({ lockedUntil: 3 })).toBe(4);
    expect(tollOf(toll)).toBe(8);

    const { answers, until, view } = build(["KIOSK", "TURF", "CASH"]);
    answers.set("1 KIOSK", pick("CROWBAR"));
    until("ITEM_BOUGHT");
    answers.set("1 TURF", takeFirst);
    until("CROWBAR_USED");
    expect(until("TURF_TAKEN_OVER")).toMatchObject({ price: 18 - 4 });
    expect(view().turfs[0]).toMatchObject({ owner: 1, takeoverPrice: 22 });
  });
});

describe("the awards", () => {
  test("are announced, given and count as a turf", () => {
    const { answers, events, until, view, board } = startBoard(
      ["CASH", "KIOSK", "CASH"],
      { rounds: 5 },
    );
    answers.set("0 KIOSK", takeFirst);
    until("AWARD_ANNOUNCED");
    expect(view()).toMatchObject({ phase: "AWARDS", awarding: "KIOSK_CASH" });
    expect(view().awards).toBeUndefined();
    until("FINISHED");
    // Everybody did everything else just as often, so there is only one.
    expect(events.filter(({ type }) => type === "AWARD_GIVEN")).toEqual([
      {
        type: "AWARD_GIVEN",
        award: "KIOSK_CASH" satisfies AwardKind,
        figures: [0],
        count: view().tallies?.[0]?.KIOSK_CASH,
      },
    ]);
    expect(view().awarding).toBeUndefined();
    // Otherwise, figure 1 would be ahead, as it never spent anything.
    expect(board.placements).toEqual([1, 2]);
  });

  test("take less than eleven seconds together", () => {
    const { AWARD_ANNOUNCED, AWARD_GIVEN } = watchMs;
    expect(rules.awardCount * (AWARD_ANNOUNCED + AWARD_GIVEN)).toBeLessThan(
      11_000,
    );
  });
});
