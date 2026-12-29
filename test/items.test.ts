import { describe, expect, test } from "vitest";
import { Board, type Ranking } from "../src/server/board.ts";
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
  {
    dice = [1, 1],
    rounds = 8,
    ...others
  }: { dice?: number[]; rounds?: 5 | 8 | 12; stock?: ItemKind[] } = {},
) {
  let draws = 0;
  const board = new Board({
    figureCount: 2,
    rounds,
    // The kiosk draws as well, and always takes the first items away.
    random: () => ((dice[draws++ % dice.length] ?? 1) - 0.5) / 6,
    now: 0,
    map: createMap(pads),
    ...others,
  });
  const events: BoardEvent[] = [];
  const asked: { figure: number; kind: DecisionKind; options: Choice[] }[] = [];
  let now = 0;
  const answers = new Map<string, Answer>();
  const ranking: { current: Ranking } = { current: [[0, 1]] };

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
    if (board.requestedGame) board.finishGame(ranking.current);
    events.push(...board.takeEvents());
  }

  return {
    board,
    events,
    asked,
    answers,
    ranking,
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
const fill = <Value>(count: number, value: Value) =>
  Array<Value>(count).fill(value);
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

/** Figure 0 buys it as soon as possible, and then uses it. */
function startWith(
  item: ItemKind,
  pads: readonly PadKind[],
  options: Parameters<typeof startBoard>[1] = {},
) {
  const game = startBoard(pads, { rounds: 12, ...options, stock: [item] });
  game.answers.set("0 KIOSK", pick(item));
  game.answers.set("0 ITEM", pick(item));
  game.until("ITEM_BOUGHT");
  return game;
}

describe("an item", () => {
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
    const { answers, events, until, view } = startWith("THIRD_DIE", [
      "KIOSK",
      "KIOSK",
    ]);
    until("THIRD_DIE_USED");
    answers.delete("0 KIOSK");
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

describe("one of the newer items", () => {
  const cashOf = (game: ReturnType<typeof startBoard>, figure: number) =>
    game.view().figures[figure]?.cash ?? 0;

  test("steals cash, but never more than there is", () => {
    const game = startWith("LONG_FINGERS", ["TRAP", "KIOSK", "SWAP"]);
    game.answers.set("0 LONG_FINGERS", takeFirst);
    game.until("LONG_FINGERS_USED");
    const before = [cashOf(game, 0), cashOf(game, 1)];
    const stolen = game.until("CASH_STOLEN");
    const amount = Math.min(rules.loot, before[1] ?? 0);
    expect(stolen).toMatchObject({ figure: 0, other: 1, amount });
    expect(cashOf(game, 0)).toBe((before[0] ?? 0) + amount);
    expect(cashOf(game, 1)).toBe((before[1] ?? 0) - amount);
    // Then the turn goes on as usual.
    const count = game.events.filter(({ type }) => type === "ROLLED").length;
    expect(game.until("ROLLED", count + 1)).toMatchObject({ figure: 0 });
  });

  test("leaves soap, on which the next one slips and stops, just once", () => {
    const pads: PadKind[] = ["CASH", "KIOSK", ...fill<PadKind>(5, "CASH")];
    const game = startWith("SOAP", pads, { dice: [3, 3] });
    const laid = game.until("SOAP_LAID");
    if (laid.type !== "SOAP_LAID") throw new Error("That is no soap");
    game.answers.delete("0 KIOSK");
    expect(game.view().soaps).toEqual([laid.pad]);
    // Whoever has laid it stands there and walks away as usual.
    expect(game.until("STEPPED", game.events.length)).toBeDefined();
    const slipped = game.until("SOAP_SLIPPED");
    const index = game.events.indexOf(slipped);
    expect(slipped).toMatchObject({ owner: 0, pad: laid.pad });
    expect(game.events[index - 1]).toMatchObject({
      type: "STEPPED",
      to: laid.pad,
    });
    game.until("ROUND_STARTED", game.view().round + 1);
    // No step in between, and the pad works as if the walk had ended there.
    expect(game.events[index + 1]).toMatchObject({
      type: "CASH_FOUND",
      pad: laid.pad,
    });
    expect(game.view().soaps).toBeUndefined();
  });

  test("shows what its owner wants, with a single die", () => {
    const pads: PadKind[] = ["CASH", "KIOSK", ...fill<PadKind>(8, "CASH")];
    const game = startWith("LOADED_DIE", pads);
    game.answers.set("0 LOADED_DIE", (options) => {
      expect(options).toEqual([1, 2, 3, 4, 5, 6, "PASS"]);
      return 5;
    });
    const used = game.events.length;
    game.until("LOADED_DIE_USED");
    game.until("CASH_FOUND", game.events.filter(isCash).length + 1);
    const events = game.events.slice(used);
    const start = events.findIndex(({ type }) => type === "LOADED_DIE_USED");
    expect(events.slice(start).map(({ type }) => type)).toEqual([
      "LOADED_DIE_USED",
      "ROLLED",
      "PICKED",
      ...fill(5, "STEPPED"),
      "CASH_FOUND",
    ]);
    expect(events[start + 1]).toMatchObject({ dice: [5] });
  });

  test.each([
    { ranking: [[1], [0]], type: "BET_WON", gain: rules.betPrize },
    { ranking: [[0], [1]], type: "BET_LOST", gain: 0 },
  ] as const)("bets on the next minigame: $type", ({ ranking, type, gain }) => {
    const game = startWith("BETTING_SLIP", ["TRAP", "KIOSK", "SWAP"]);
    game.answers.set("0 BETTING_SLIP", () => 1);
    game.ranking.current = ranking;
    game.until("BET_PLACED");
    expect(game.view().figures[0]?.bet).toBe(1);
    game.answers.delete("0 ITEM");
    game.until("PAID_OUT", 2 * game.view().round);
    const cash = cashOf(game, 0);
    expect(game.until(type)).toMatchObject({ figure: 0, other: 1 });
    expect(cashOf(game, 0)).toBe(cash + gain);
    expect(game.view().figures[0]?.bet).toBeUndefined();
  });

  test("trades turfs, but none with a tower or a lock", () => {
    const pads: PadKind[] = ["TURF", "KIOSK", "TURF", "TURF", "TURF"];
    const game = startWith("MOVING_VAN", pads);
    game.answers.set("TURF", takeFirst);
    game.answers.set("0 MOVING_VAN", takeFirst);
    game.answers.set("0 VAN_LOAD", takeFirst);
    const traded = game.until("TURFS_TRADED");
    if (traded.type !== "TURFS_TRADED") throw new Error("Nobody traded");
    const ownerOf = (pad: number) =>
      game.view().turfs.find((turf) => turf.pad === pad)?.owner;
    expect(traded).toMatchObject({ figure: 0, other: 1 });
    expect(ownerOf(traded.taken)).toBe(0);
    expect(ownerOf(traded.given)).toBe(1);
    expect(game.view().figures[0]?.items ?? []).not.toContain("MOVING_VAN");
  });

  test("does not offer a van if everything has a tower", () => {
    const pads: PadKind[] = ["TURF", "KIOSK", "TURF", "TURF", "TURF"];
    const game = startWith("MOVING_VAN", pads);
    game.answers.set("TURF", takeFirst);
    game.answers.set("EXTEND", takeFirst);
    game.answers.set("0 MOVING_VAN", (options) => {
      const { turfs } = game.view();
      for (const pad of options) {
        const turf = turfs.find((one) => one.pad === pad);
        expect(turf?.isExtended).toBeUndefined();
        expect(turf?.owner).not.toBe(0);
      }
      return "PASS";
    });
    game.until("AWARD_COUNTED");
  });
});

const isCash = ({ type }: BoardEvent) => type === "CASH_FOUND";

describe("a watchtower", () => {
  const pads: PadKind[] = ["CASH", "TURF", "CASH"];
  /** Figure 0 has one, and nobody else has anything. */
  function build(kinds = pads) {
    const game = startBoard(kinds, { rounds: 12, stock: ["CROWBAR"] });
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
    expect(view()).toMatchObject({
      phase: "AWARDS",
      show: { step: { type: "AWARD_ANNOUNCED", award: "KIOSK_CASH" } },
    });
    // The numbers would already say who gets it.
    expect(view().show?.counts).toBeUndefined();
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
    expect(view().show).toBeUndefined();
    // Otherwise, figure 1 would be ahead, as it never spent anything.
    expect(board.placements).toEqual([1, 2]);
  });
});
