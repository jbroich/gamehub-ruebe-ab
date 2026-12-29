import { describe, expect, test } from "vitest";
import {
  findCloseUp,
  findHandover,
} from "../../../src/client/scene/board/close-up.ts";
import type { Cue } from "../../../src/client/scene/board/director.ts";
import { findPart } from "../../../src/client/scene/board/gang.ts";
import {
  grabMs,
  planCashFlight,
} from "../../../src/client/scene/board/timing.ts";
import {
  type BoardEvent,
  rules,
  type Tempo,
  tempos,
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

function createCue(event: BoardEvent): Cue {
  const times = { startsAt: 0, arrivesAt: 1, endsAt: 1, freeAt: 1 };
  return { event, ...times, stretch: 1, receivedAt: 0 };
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

  test("is where it happens, and a duel is over at whoever has the turn", () => {
    const pads = [10, 11, 12];
    const find = (event: BoardEvent, turn?: number) =>
      findCloseUp([createCue(event)], () => true, pads, turn)?.pad;
    expect(find(toll, 1)).toBe(3);
    expect(find(takeover, 1)).toBe(3);
    expect(find(duel, 1)).toBe(11);
    expect(find(duel)).toBe(10);
  });

  test("is over as soon as something else may happen", () => {
    const cues = [createCue(toll)];
    expect(findCloseUp(cues, () => false, [0, 1, 2], 1)).toBeUndefined();
  });

  test("first shows who it is about, then one is sad and the other happy", () => {
    const pair = { giver: 1 };
    expect(findPart(pair, 1, 0)).toBe("STAND");
    expect(findPart(pair, 2, 0)).toBe("REACH");
    expect(findPart(pair, 1, 1500)).toBe("SULK");
    expect(findPart(pair, 2, 1500)).toBe("CHEER");
  });

  test.each(Object.keys(tempos) as Tempo[])(
    "lasts until all the cash is there (%s)",
    (tempo) => {
      for (const amount of [1, 2, 5, rules.duelStake, 40]) {
        const { count, startsAt, delay, duration } = planCashFlight(
          amount,
          true,
        );
        expect(startsAt).toBe(grabMs);
        const arrivesAt = startsAt + (count - 1) * delay + duration;
        for (const event of [
          { ...toll, amount },
          { ...duel, amount },
        ]) {
          expect(arrivesAt).toBeLessThanOrEqual(watchMsOf(event, tempo));
        }
      }
    },
  );

  test("nobody waits for somebody who is broke", () => {
    expect(watchMsOf({ ...toll, amount: 0 })).toBe(0);
    expect(waitMsOf(toll)).toBeGreaterThan(watchMsOf(toll));
  });
});
