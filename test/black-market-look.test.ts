import { describe, expect, test } from "vitest";
import { blackMarket as look } from "../src/client/minigames/black-market/black-market.ts";
import {
  findProfit,
  MarketWatch,
  outSecondsOf,
  totalSecondsOf,
} from "../src/client/minigames/black-market/market-watch.ts";
import { OwnBidding } from "../src/client/minigames/black-market/own-bidding.ts";
import {
  describeSale,
  describeTag,
  valueOf,
} from "../src/client/minigames/black-market/words.ts";
import type { Moment } from "../src/client/minigames/moment.ts";
import {
  blackMarket,
  type BlackMarketDetails,
  type BlackMarketPrivateDetails,
  createBlackMarketPawns,
  createBlackMarketRules,
  findShowSteps,
  type Good,
  goods,
  type Sale,
} from "../src/shared/minigames/black-market.ts";
import { idle, stepsPerSecond, type Input } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

const sale: Sale = {
  step: 100,
  shown: ["SILVER"],
  hidden: ["STINK_BOMB", "GOLD"],
  bids: [3, 0, 6],
  buyer: 2,
};
/** The open one, which nobody wanted. Long before all of this. */
const practice: Sale = {
  step: -200,
  shown: ["SILVER", "SOUP"],
  hidden: [],
  bids: [0, 0, 0],
};
const details: BlackMarketDetails = {
  figureCount: 3,
  comesAt: 100 + findShowSteps(sale),
  opensAt: 160 + findShowSteps(sale),
  closesAt: 500,
  hasBid: [false, false, false],
  log: [practice, sale],
};

function momentAt(seenStep: number, more: Partial<Moment> = {}): Moment {
  return {
    phase: "PLAYING",
    startsIn: 0,
    step: seenStep + 5,
    seenStep,
    pawns: createBlackMarketPawns(3),
    winners: [],
    ...more,
  };
}

/** Somebody who has seen the gold through the crack. */
function watchAsBuyer(): MarketWatch {
  const own = { position: 2, bid: 0, isDone: false } as const;
  const first: BlackMarketDetails = {
    ...details,
    comesAt: 1,
    opensAt: 60,
    log: [practice],
    shown: sale.shown,
  };
  const watch = new MarketWatch(first, { ...own, glimpse: "GOLD" });
  watch.update(details, own);
  return watch;
}

const stepOf = (seconds: number) => 100 + Math.ceil(seconds * stepsPerSecond);

describe("the slots of a crate", () => {
  const goodsAt = (watch: MarketWatch, step: number) =>
    watch.findSlots(momentAt(step)).map(({ good }) => good);

  test("show what sticks out, what only you see, and that there is more", () => {
    const watch = watchAsBuyer();
    // Between two crates, there is nothing to see.
    expect(watch.findSlots(momentAt(details.comesAt))).toEqual([]);
    watch.update(
      { ...details, comesAt: 1, log: [practice], shown: ["SILVER"] },
      { position: 2, bid: 0, isDone: false, glimpse: "GOLD" },
    );
    expect(watch.findSlots(momentAt(90))).toEqual([
      { good: "SILVER", secrecy: "PUBLIC" },
      { good: "GOLD", secrecy: "MINE" },
      { secrecy: "HIDDEN" },
    ]);
  });

  test("open one after the other, in the same order for everybody", () => {
    const watch = watchAsBuyer();
    const before = watch.findSlots(momentAt(101));
    expect(before.map(({ secrecy }) => secrecy)).toEqual([
      "PUBLIC",
      "MINE",
      "HIDDEN",
    ]);
    const slotsAt = (seconds: number) =>
      watch.findSlots(momentAt(stepOf(seconds)));
    // The bomb is the first one for everybody, and what you know stays in front.
    expect(slotsAt(outSecondsOf(0))).toEqual([
      { good: "SILVER", secrecy: "PUBLIC" },
      { good: "GOLD", secrecy: "MINE" },
      { good: "STINK_BOMB", secrecy: "PUBLIC" },
    ]);
    expect(goodsAt(watch, stepOf(outSecondsOf(1)))).toEqual([
      "SILVER",
      "GOLD",
      "STINK_BOMB",
    ]);
  });

  test("stay until everybody sees that the crate is sold", () => {
    const watch = watchAsBuyer();
    // The page already has the news, and the server no crate anymore.
    const pending = momentAt(97);
    expect(watch.findScene(pending)).toBeUndefined();
    expect(watch.findSlots(pending).map(({ secrecy }) => secrecy)).toEqual([
      "PUBLIC",
      "MINE",
      "HIDDEN",
    ]);
    expect(watch.findCrate(pending)).toBe(1);
    expect(watch.readOwnBid(pending)).toEqual({ bid: 6, isDone: true });
    // But nobody else may read the bids yet.
    expect([0, 1].map((at) => describeTag(watch, at, pending))).toEqual([
      "steht",
      "steht",
    ]);
  });

  test("tell whoever only watches nothing too early", () => {
    const watch = new MarketWatch(details);
    expect(goodsAt(watch, 101)).toEqual(["SILVER", undefined, undefined]);
    expect(goodsAt(watch, 99)).toEqual(["SILVER", undefined, undefined]);
    expect(watch.readOwnBid(momentAt(300))).toBeUndefined();
  });

  test("fly out of a new crate one after the other, before anybody bids", () => {
    const watch = watchAsBuyer();
    const first = { ...details, comesAt: 100, opensAt: 166, log: [practice] };
    watch.update(
      { ...first, shown: ["SILVER"] },
      { position: 2, bid: 0, isDone: false, glimpse: "GOLD" },
    );
    const outAt = (step: number) => watch.countOut(momentAt(step, { step }));
    expect(outAt(101)).toBe(0);
    expect(outAt(125)).toBe(1);
    expect(outAt(140)).toBe(2);
    expect(outAt(165)).toBeGreaterThanOrEqual(3);
    // The crack begins to shine when it is its turn, and not before.
    const shineAt = (step: number) => watch.findShine(momentAt(step, { step }));
    expect(shineAt(125)).toBe(0);
    expect(shineAt(140)).toBe(1);
    expect(watch.findTimeLeft(momentAt(150, { step: 150 }))).toBeUndefined();
    expect(watch.findTimeLeft(momentAt(166, { step: 166 }))).toBe(1);
  });

  test("everybody can see what a bid for the open crate would bring", () => {
    const own = { position: 0, bid: 0, isDone: false };
    const open = { ...details, comesAt: 1, opensAt: 60, log: [] };
    const watch = new MarketWatch({ ...open, shown: ["GOLD", "SOUP"] }, own);
    expect(watch.findOpenProfit(momentAt(70), 4)).toBe(5);
    expect(watch.findOpenProfit(momentAt(70), 11)).toBe(-2);
    expect(watch.findOpenProfit(momentAt(70), 0)).toBe(0);
    // From then on, it is a secret again how good a bid is.
    expect(watchAsBuyer().findOpenProfit(momentAt(300), 4)).toBeUndefined();
  });
});

describe("money", () => {
  test("changes hands when everybody can see it", () => {
    const watch = watchAsBuyer();
    const purseAt = (step: number) => watch.readPurses(momentAt(step))[2];
    expect(purseAt(99)).toBe(12);
    expect(purseAt(101)).toBe(12);
    // First the price is gone, and only in the end the goods count.
    expect(purseAt(stepOf(outSecondsOf(0)))).toBe(6);
    expect(purseAt(stepOf(totalSecondsOf(sale)))).toBe(13);
    expect(purseAt(1000)).toBe(13);
  });

  test("bids appear above everybody at once, then only the highest", () => {
    const watch = watchAsBuyer();
    const tagsAt = (step: number) =>
      [0, 1, 2].map((position) => describeTag(watch, position, momentAt(step)));
    expect(tagsAt(101)).toEqual(["3", "nix", "6"]);
    expect(tagsAt(stepOf(outSecondsOf(0)))).toEqual(["", "", "6"]);
    watch.update({ ...details, hasBid: [true, false, false] });
    expect(tagsAt(400)).toEqual(["steht", "", ""]);
  });
});

describe("the own bid", () => {
  const more: Input = { ...idle, x: 1 };
  const unknown: BlackMarketPrivateDetails = {
    position: 0,
    bid: 0,
    isDone: false,
  };

  test("reacts before the server has answered", () => {
    const own = new OwnBidding();
    own.note(10, more);
    own.note(11, idle);
    own.note(12, more);
    expect(own.read(5, 12, unknown).bid).toBe(2);
    // Prediction runs the same steps again and again.
    own.note(11, idle);
    own.note(12, more);
    expect(own.read(5, 12, unknown).bid).toBe(2);
    // Whatever was pressed for the crate before does not count.
    expect(own.read(12, 12, unknown).bid).toBe(1);
  });

  test("believes the server if a message was lost", () => {
    const own = new OwnBidding();
    own.note(10, more);
    for (let step = 11; step <= 30; step++) own.note(step, idle);
    expect(own.read(5, 12, unknown).bid).toBe(1);
    for (let step = 31; step <= 40; step++) own.note(step, idle);
    expect(own.read(5, 12, unknown).bid).toBe(0);
    const handedIn = { ...unknown, bid: 7, isDone: true };
    expect(own.read(5, 12, handedIn)).toEqual({ bid: 7, isDone: true });
  });

  test("is the same on the page and on the server, whatever is pressed", () => {
    const random = createRandom(3);
    const rules = createBlackMarketRules({ figureCount: 2, random });
    const round = look.start(rules.details, 2, rules.privateDetailsFor(1));
    const watch = new MarketWatch(rules.details, rules.privateDetailsFor(1));
    let comparedCount = 0;
    for (let step = 1; !rules.isOver; step++) {
      const x = random() < 0.4 ? 1 : random() < 0.2 ? -1 : 0;
      const jump = random() < 0.008;
      const inputs = [idle, { ...idle, x, jump }];
      watch.move(rules.pawns, inputs, step);
      rules.step(rules.pawns, inputs, step);
      const own = rules.privateDetailsFor(1);
      // The page knows its keys, but not yet what the server made of them.
      const shown = watch.readOwnBid(momentAt(step, { step, seenStep: step }));
      // In the step of a sale, the server is already busy with the next crate.
      const isSameCrate = rules.details.log.length === watch.details.log.length;
      if (shown && isSameCrate) {
        expect(shown).toMatchObject({ bid: own.bid, isDone: own.isDone });
        comparedCount++;
      }
      watch.update(rules.details, own);
    }
    expect(comparedCount).toBeGreaterThan(300);
    expect(round.waitingPawns).toHaveLength(2);
  });
});

describe("words", () => {
  const names = ["Mia", "Jonas", "Lena"];
  const sell = (hidden: Good[], bid: number): Sale => ({
    ...sale,
    hidden,
    bids: [0, 0, bid],
  });

  test("fit how good the deal was", () => {
    expect(describeSale(sell(["GOLD", "GOLD"], 1), names)).toBe(
      "Lena macht das Geschäft der Nacht.",
    );
    expect(describeSale(sell(["SHOE", "SHOE"], 4), names)).toBe(
      "Lena macht 1 Kröte gut.",
    );
    expect(describeSale(sell(["RAT", "FISH"], 3), names)).toBe(
      "Lena zahlt 3 Kröten drauf.",
    );
    const { buyer: _, ...unsold } = sell(["RAT", "RAT"], 0);
    expect(describeSale(unsold, names)).toMatch(/^Keiner will sie/);
    expect(Object.keys(goods).map((good) => valueOf(good as Good))).toEqual([
      "+7",
      "+5",
      "+3",
      "+2",
      "0",
      "−2",
      "−3",
      "−5",
    ]);
  });

  test("come only once everything is on the table", () => {
    const round = look.start(details, 3);
    const total = stepOf(totalSecondsOf(sale));
    expect(round.tellNews?.(momentAt(total - 1), names)).toBe("");
    expect(round.tellNews?.(momentAt(total), names)).toBe(
      "Lena macht 1 Kröte gut.",
    );
    expect(round.readScore?.(2, momentAt(total))).toEqual({ value: 13 });
    expect(round.describePawn(2, momentAt(total))).toBe("gewinnt");
    expect(round.readMeter(momentAt(total)).value).toBe("2/4");
    expect(round.readMeter(momentAt(400)).value).toBe("3/4");
    expect(blackMarket.crates).toHaveLength(4);
    expect(round.tellNews?.(momentAt(400), names)).toBe("");
    expect(
      look.start({ ...details, log: [] }, 3).tellNews?.(momentAt(9), names),
    ).toBe("Erste Kiste: alles offen");
  });
});

describe("what nobody may miss", () => {
  test("is told exactly once: who buys, and everything that comes out", () => {
    const round = look.start(details, 3);
    const told = [];
    for (let step = 90; step < 300; step++) {
      const [now, before] = [momentAt(step), momentAt(step - 1)];
      told.push(...(round.findHappenings?.(now, before) ?? []));
    }
    expect(
      told.map(({ kind, position, text }) => [kind, position, text]),
    ).toEqual([
      ["TAKE", 2, "Gekauft!"],
      ["LOSE", undefined, "−5"],
      ["BRING", undefined, "+7"],
    ]);
  });

  test("whoever has not handed in a bid is warned, and nobody else", () => {
    const open = {
      ...details,
      comesAt: 1,
      opensAt: 60,
      closesAt: 300,
      log: [],
    };
    const own = { position: 1, bid: 0, isDone: false };
    const listen = (at: number, isDone: boolean) => {
      const shown: Good[] = ["GOLD", "SOUP"];
      const round = look.start({ ...open, shown }, 3, { ...own, isDone });
      round.join?.(at);
      return Array.from({ length: 200 }, (_, index) => 100 + index).flatMap(
        (step) =>
          round.findHappenings?.(momentAt(step), momentAt(step - 1)) ?? [],
      );
    };
    expect(listen(1, false)).toEqual([
      { kind: "WARN", position: 1, text: "Gleich zu!" },
    ]);
    expect(listen(1, true)).toEqual([]);
    expect(listen(-1, false)).toEqual([]);
  });
});

describe("the demo", () => {
  test.each([
    [2, 0],
    [4, 3],
    [6, -1],
  ])("shows a good deal and a bad one (%i figures, %i)", (count, own) => {
    const round = look.demo?.start(count, own);
    if (!round) throw new Error("There is no demo");
    const { rules, star, length, captions } = round;
    expect(star).toBe(Math.max(0, own));
    let { pawns } = rules;
    for (let step = 1; step <= length; step++) {
      expect(rules.isOver).toBe(false);
      pawns = rules.step(pawns, round.steer(pawns, step), step);
    }
    const { log } = rules.details as BlackMarketDetails;
    expect(log).toHaveLength(2);
    const [good, bad] = log as [Sale, Sale];
    expect(good.buyer).toBe(star);
    expect(findProfit(good)).toBeGreaterThan(0);
    // The star has seen what is in there, and somebody else has not.
    expect(bad.buyer).not.toBe(star);
    expect(findProfit(bad)).toBeLessThan(0);
    // Everybody has seen the bill before it begins again.
    expect(length).toBeGreaterThan(
      bad.step + stepsPerSecond * totalSecondsOf(bad),
    );
    expect(length).toBeLessThanOrEqual(16 * stepsPerSecond);
    for (const { text } of captions) expect(text.length).toBeLessThan(46);
    expect(look.goal?.length).toBeLessThan(61);
  });
});
