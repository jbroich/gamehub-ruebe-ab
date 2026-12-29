import { describe, expect, test } from "vitest";
import type { Cue } from "../../../src/client/scene/board/director.ts";
import {
  chooseShot,
  type Situation,
} from "../../../src/client/scene/board/shot.ts";
import type { BoardEvent } from "../../../src/shared/board.ts";

const you = 0;

function shoot(
  events: readonly BoardEvent[],
  changes: Partial<Situation> = {},
): ReturnType<typeof chooseShot> {
  const running: Cue[] = events.map((event) => ({
    event,
    startsAt: 0,
    arrivesAt: 1,
    endsAt: 1,
    freeAt: 1,
    stretch: 1,
    receivedAt: 0,
  }));
  return chooseShot({
    you,
    turn: 2,
    isMapOpen: false,
    isOpening: false,
    isDeciding: false,
    pointedAt: undefined,
    running,
    clock: { ageOf: () => 0, timeLeftOf: () => 5000 },
    ...changes,
  });
}

const claim = { type: "TURF_CLAIMED", figure: 2, pad: 7, price: 8 } as const;
const step = { type: "STEPPED", figure: 2, from: 3, to: 4 } as const;

describe("the camera", () => {
  test("follows whoever has the turn, no matter what they do", () => {
    expect(shoot([])).toBe(2);
    expect(shoot([step])).toBe(2);
    expect(shoot([claim])).toBe(2);
    expect(shoot([{ type: "TRAPPED", figure: 2, from: 6, to: 46 }])).toBe(2);
    expect(shoot([step], { turn: 3 })).toBe(3);
  });

  test("goes from one first turf to the next", () => {
    const deal = { type: "TURF_DEALT", figure: 1, pad: 35 } as const;
    const opening = { turn: undefined, isOpening: true };
    expect(shoot([], opening)).toBe("MAP");
    expect(shoot([deal], opening)).toEqual({ pad: 35 });
    expect(shoot([deal], { ...opening, isMapOpen: true })).toBe("MAP");
    // Between two of them, it does not go back to the map.
    expect(shoot([], { ...opening, shownPad: 35 })).toEqual({ pad: 35 });
  });

  test("returns to the own figure for its turn, and around a minigame", () => {
    expect(shoot([claim], { turn: you })).toBe(you);
    expect(shoot([], { turn: undefined })).toBe(you);
  });

  test("returns as soon as the player has to decide", () => {
    expect(shoot([claim], { isDeciding: true })).toBe(you);
  });

  test("shows the figure a player is about to choose", () => {
    expect(shoot([], { isDeciding: true, pointedAt: 3 })).toBe(3);
  });

  test("shows everybody their own payment, also in the middle of a turn", () => {
    const pay = (figure: number) =>
      ({ type: "PAID_OUT", figure, placement: 1, amount: 5 }) as const;
    expect(shoot([pay(3), pay(you), pay(2)])).toBe(you);
    expect(shoot([pay(you), { type: "TURN_STARTED", figure: 2 }])).toBe(2);
  });

  test("stays with the player whom somebody else drags along", () => {
    const swap = { type: "SWAPPED", figure: 2, from: 4, to: 9 } as const;
    expect(shoot([{ ...swap, other: you }])).toBe(you);
    expect(shoot([{ ...swap, other: 1 }])).toBe(2);
    const duel = { type: "DUEL_STARTED", challenger: 2 } as const;
    expect(shoot([{ ...duel, opponent: you }])).toBe(you);
    expect(shoot([{ ...duel, opponent: 1 }])).toBe(2);
    const won = { type: "DUEL_WON", winner: 2, amount: 3 } as const;
    expect(shoot([{ ...won, loser: you }])).toBe(you);
    expect(shoot([{ ...won, loser: 1 }])).toBe(2);
  });

  test("shows who uses an item, then where it works, then the thrower again", () => {
    const lock = { type: "TURF_LOCKED", figure: 2, pad: 57, until: 4 } as const;
    const glue = { type: "GLUE_SPILLED", figure: 2, other: 1 } as const;
    const at = (age: number, timeLeft: number) => ({
      clock: { ageOf: () => age, timeLeftOf: () => timeLeft },
    });
    expect(shoot([lock], at(200, 5000))).toBe(2);
    expect(shoot([lock], at(1500, 3000))).toEqual({ pad: 57 });
    expect(shoot([lock], at(5000, 300))).toBe(2);
    expect(shoot([glue], at(200, 5000))).toBe(2);
    expect(shoot([glue], at(1500, 3000))).toBe(1);
    expect(shoot([{ ...glue, other: you }], at(1500, 3000))).toBe(you);
    expect(shoot([glue], at(5000, 300))).toBe(2);
  });

  test("shows both turfs of a trade, and whoever has bet", () => {
    const trade = { type: "TURFS_TRADED", figure: 2, other: 1 } as const;
    const both = { ...trade, taken: 16, given: 57 };
    const at = (age: number, timeLeft: number) => ({
      clock: { ageOf: () => age, timeLeftOf: () => timeLeft },
    });
    expect(shoot([both], at(200, 5000))).toBe(2);
    expect(shoot([both], at(2000, 3500))).toEqual({ pad: 16 });
    expect(shoot([both], at(3600, 1800))).toEqual({ pad: 57 });
    expect(shoot([both], at(5400, 300))).toBe(2);
    const bet = { figure: 3, other: 1, amount: 6 } as const;
    // The minigame is over, so nobody has the turn.
    const over = { turn: undefined };
    expect(shoot([{ type: "BET_WON", ...bet }], over)).toBe(3);
    expect(shoot([{ type: "BET_LOST", figure: 3, other: 1 }], over)).toBe(3);
  });

  test("leaves them as soon as somebody else has the turn", () => {
    const won = { type: "DUEL_WON", winner: 2, loser: you, amount: 3 } as const;
    const start = { type: "TURN_STARTED", figure: 3 } as const;
    expect(shoot([won, start], { turn: 3 })).toBe(3);
  });

  test("shows the turf that the player just lost", () => {
    const takeover = { ...claim, type: "TURF_TAKEN_OVER" } as const;
    expect(shoot([{ ...takeover, previousOwner: you }])).toBe(2);
  });

  test("shows the map for as long as the player wants to see it", () => {
    expect(shoot([claim], { isMapOpen: true })).toBe("MAP");
    expect(shoot([claim], { isMapOpen: true, isDeciding: true })).toBe("MAP");
  });
});
