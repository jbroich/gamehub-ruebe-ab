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
    endsAt: 1,
    receivedAt: 0,
  }));
  return chooseShot({
    you,
    phase: "PADS",
    isMapOpen: false,
    isDeciding: false,
    pointedAt: undefined,
    deciding: [],
    running,
    ...changes,
  });
}

const claim = { type: "TURF_CLAIMED", figure: 2, pad: 7, price: 8 } as const;
const step = { type: "STEPPED", figure: 2, from: 3, to: 4 } as const;

describe("the camera", () => {
  test("follows the own figure while everybody walks", () => {
    expect(shoot([step], { phase: "WALK" })).toBe(you);
  });

  test("shows others when something important happens to them", () => {
    expect(shoot([claim])).toBe(2);
    expect(shoot([{ type: "TRAPPED", figure: 3, from: 6, to: 46 }])).toBe(3);
    const found = { type: "CASH_FOUND", figure: 3, pad: 8, amount: 3 } as const;
    expect(shoot([found])).toBe(you);
  });

  test("shows the latest of two important things", () => {
    expect(shoot([claim, { ...claim, figure: 3, pad: 60 }])).toBe(3);
  });

  test("returns as soon as the player has to decide", () => {
    expect(shoot([claim], { isDeciding: true })).toBe(you);
  });

  test("shows the figure a player is about to choose", () => {
    expect(shoot([], { isDeciding: true, pointedAt: 3 })).toBe(3);
  });

  test("stays with the player whom somebody else drags along", () => {
    const swap = { type: "SWAPPED", figure: 2, from: 4, to: 9 } as const;
    expect(shoot([{ ...swap, other: you }])).toBe(you);
    expect(shoot([{ ...swap, other: 1 }])).toBe(2);
    const duel = { type: "DUEL_STARTED", challenger: 1 } as const;
    expect(shoot([{ ...duel, opponent: you }])).toBe(you);
    expect(shoot([{ ...duel, opponent: 2 }])).toBe(1);
    const won = { type: "DUEL_WON", winner: 1, amount: 3 } as const;
    expect(shoot([{ ...won, loser: you }])).toBe(you);
  });

  test("shows the turf that the player just lost", () => {
    const takeover = { ...claim, type: "TURF_TAKEN_OVER" } as const;
    expect(shoot([{ ...takeover, previousOwner: you }])).toBe(2);
  });

  test("shows whom everybody waits for, if that is a single one", () => {
    expect(shoot([], { deciding: [3] })).toBe(3);
    expect(shoot([], { deciding: [2, 3] })).toBe(you);
    // While everybody walks, the others at a fork are none of our business.
    expect(shoot([], { deciding: [3], phase: "WALK" })).toBe(you);
  });

  test("shows the map for as long as the player wants to see it", () => {
    expect(shoot([claim], { isMapOpen: true, isDeciding: true })).toBe("MAP");
  });
});
