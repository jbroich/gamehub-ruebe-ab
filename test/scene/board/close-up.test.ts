import { describe, expect, test } from "vitest";
import {
  findCloseUp,
  findHandover,
} from "../../../src/client/scene/board/close-up.ts";
import type { Cue } from "../../../src/client/scene/board/director.ts";
import { findPart } from "../../../src/client/scene/board/gang.ts";
import {
  countHandedOver,
  handoverFlightMs,
  ownerShownMs,
  planHandover,
  takerShownMs,
} from "../../../src/client/scene/board/timing.ts";
import {
  type BoardEvent,
  rules,
  waitMsOf,
  watchMsOf,
} from "../../../src/shared/board.ts";

const toll = {
  type: "TOLL_PAID",
  figure: 1,
  owner: 2,
  pad: 3,
  amount: 4,
} as const;
const takeover = {
  type: "TURF_TAKEN_OVER",
  figure: 1,
  previousOwner: 2,
  pad: 3,
  price: 12,
} as const;
const duel = { type: "DUEL_WON", winner: 0, loser: 1, amount: 5 } as const;

/** A show in which only this happens, since `age` */
function direct(event: BoardEvent, age: number, isHeld = true) {
  const times = { startsAt: 0, arrivesAt: 1, endsAt: 1, freeAt: 1 };
  const cue: Cue = { event, ...times, stretch: 1, receivedAt: 0 };
  return { running: [cue], ageOf: () => age, isHeld: () => isHeld };
}

describe("a close-up", () => {
  test("knows who loses something and who gets it", () => {
    expect(findHandover(toll)).toEqual({ giver: 1, taker: 2 });
    expect(findHandover(takeover)).toEqual({ giver: 2, taker: 1 });
    expect(findHandover(duel)).toEqual({ giver: 1, taker: 0 });
  });

  test("does not show anything that nobody loses", () => {
    expect(findHandover({ ...toll, amount: 0 })).toBeUndefined();
    expect(findHandover({ ...duel, amount: 0 })).toBeUndefined();
    const claim = { type: "TURF_CLAIMED", figure: 1, pad: 3, price: 8 };
    expect(findHandover(claim as BoardEvent)).toBeUndefined();
  });

  test("goes from whoever pays to whoever gets it", () => {
    const look = (event: BoardEvent, age: number) => {
      const closeUp = findCloseUp(direct(event, age));
      return closeUp && [closeUp.figure, closeUp.isGiving];
    };
    expect(look(toll, 0)).toEqual([1, true]);
    expect(look(toll, takerShownMs)).toEqual([2, false]);
    expect(look(duel, 0)).toEqual([1, true]);
    expect(look(duel, takerShownMs)).toEqual([0, false]);
    // A turf changes hands where the new owner stands.
    expect(look(takeover, 0)).toEqual([1, false]);
    expect(look(takeover, ownerShownMs)).toEqual([2, true]);
  });

  test("is over as soon as something else may happen", () => {
    expect(findCloseUp(direct(toll, 0, false))).toBeUndefined();
    expect(findPart(direct(toll, 0, false), 1)).toBeUndefined();
  });

  test("one is sad once it is gone, the other one happy once it is there", () => {
    expect(findPart(direct(toll, 0), 1)).toBe("STAND");
    expect(findPart(direct(toll, 1500), 1)).toBe("SULK");
    expect(findPart(direct(toll, 1500), 2)).toBe("STAND");
    expect(findPart(direct(toll, 3500), 2)).toBe("CHEER");
    expect(findPart(direct(takeover, 100), 1)).toBe("REACH");
    expect(findPart(direct(takeover, 1500), 1)).toBe("CHEER");
    expect(findPart(direct(takeover, 2500), 2)).toBe("SULK");
    expect(findPart(direct(toll, 1500), 0)).toBeUndefined();
  });

  test.each([1, 2, 5, rules.duelStake, 40])(
    "shows all %i cash leaving first, and then arriving",
    (amount) => {
      const { count, delay, leavesAt, fallsAt } = planHandover(amount);
      const isGone = leavesAt + (count - 1) * delay;
      const isThere = fallsAt + (count - 1) * delay + handoverFlightMs;
      expect(isGone).toBeLessThan(takerShownMs);
      expect(fallsAt).toBeGreaterThan(takerShownMs);
      expect(isThere).toBeLessThan(watchMsOf({ ...toll, amount }));
      expect(isThere).toBeLessThan(watchMsOf({ ...duel, amount }));

      expect(countHandedOver(amount, true, 0)).toBe(0);
      expect(countHandedOver(amount, true, isGone)).toBe(amount);
      expect(countHandedOver(amount, false, fallsAt)).toBe(0);
      expect(countHandedOver(amount, false, isThere)).toBe(amount);
    },
  );

  test("stays long enough at whoever has lost a turf", () => {
    expect(watchMsOf(takeover) - ownerShownMs).toBeGreaterThan(1000);
  });

  test("nobody waits for somebody who is broke", () => {
    expect(watchMsOf({ ...toll, amount: 0 })).toBe(0);
    expect(waitMsOf(toll)).toBeGreaterThan(watchMsOf(toll));
  });
});
