import { describe, expect, test } from "vitest";
import type { Moment } from "../src/client/minigames/moment.ts";
import { Stock } from "../src/client/minigames/stocktaking/stock.ts";
import { stocktaking } from "../src/client/minigames/stocktaking/stocktaking.ts";
import {
  findBayCenter,
  findSchedule,
  type Shelf,
  type StocktakingDetails,
} from "../src/shared/minigames/stocktaking.ts";
import { createPawn } from "../src/shared/movement.ts";

const round = { number: 0, startsAt: 20 };
const { closesAt, closedAt, reopensAt, endsAt, leavesAt } = findSchedule(round);
const before: Shelf = ["RADIO", undefined, "FISH"];
const after: Shelf = [undefined, undefined, "FISH"];
const details: StocktakingDetails = { places: [1, 0], round, scores: [0, 1] };
const solved: StocktakingDetails = {
  ...details,
  after,
  scores: [3, 1],
  solution: {
    change: "MISSING",
    places: [0],
    before: ["RADIO"],
    points: [3, 0],
  },
};

describe("the shelf on a page", () => {
  test("is only visible while the shutter is open", () => {
    const stock = new Stock({ ...details, before });
    expect(stock.viewAt(19)).toEqual({ openShare: 0 });
    expect(stock.viewAt(40)).toEqual({ openShare: 1, shelf: before });
    // The server already keeps it for itself, but here it is still closing.
    stock.update(details);
    const { openShare, shelf } = stock.viewAt(closesAt + 3);
    expect(openShare).toBeGreaterThan(0);
    expect(openShare).toBeLessThan(1);
    expect(shelf).toBe(before);
    expect(stock.viewAt(closedAt)).toEqual({ openShare: 0 });
    // From now on, the page does not know it either.
    expect(stock.viewAt(closesAt).shelf).toBeUndefined();
  });

  test("comes back with a difference, and the solution comes last", () => {
    const stock = new Stock({ ...details, after });
    expect(stock.viewAt(reopensAt)).toEqual({ openShare: 0 });
    expect(stock.viewAt(reopensAt + 20)).toEqual({
      openShare: 1,
      shelf: after,
    });
    stock.update(solved);
    // The page shows the others in the past, and the solution with them.
    expect(stock.solutionAt(endsAt - 1)).toBeUndefined();
    expect(stock.solutionAt(endsAt)).toBe(solved.solution);
    expect(stock.viewAt(leavesAt + 7)).toEqual({ openShare: 0 });
  });
});

describe("what the page says", () => {
  const pawns = [createPawn(findBayCenter(0), 0), createPawn(0.5, 0)];
  const momentAt = (step: number, changes: Partial<Moment> = {}): Moment => ({
    phase: "PLAYING",
    startsIn: 0,
    step,
    seenStep: step,
    pawns,
    winners: [],
    ...changes,
  });

  test("tells the points, and where somebody stands once that matters", () => {
    const game = stocktaking.start(details, 2);
    const describeAll = (moment: Moment) =>
      pawns.map((_, position) => game.describePawn(position, moment));
    expect(describeAll(momentAt(40))).toEqual(["0 Punkte", "1 Punkt"]);
    expect(describeAll(momentAt(reopensAt + 5))).toEqual([
      "vor Fach 1",
      "vor Fach 3",
    ]);
    game.update(solved);
    expect(describeAll(momentAt(endsAt))).toEqual([
      "+3, macht 3",
      "nichts, bleibt 1",
    ]);
  });

  test("tells what to do and how much time is left", () => {
    const game = stocktaking.start(details, 2);
    const read = (step: number) => game.readMeter(momentAt(step)).value;
    expect([10, 40, closedAt, endsAt - 45, endsAt].map(read)).toEqual([
      "Achtung!",
      "Merken!",
      "Zu!",
      "1,5",
      "Stopp!",
    ]);
    expect(game.readMeter(momentAt(40)).caption).toBe("Runde 1 von 4");
    const last = { ...details, round: { number: 3, startsAt: 20 } };
    game.update(last);
    expect(game.readMeter(momentAt(40)).caption).toBe("Letzte zählt doppelt");
  });

  test("tells what it was and who knew it", () => {
    const game = stocktaking.start(solved, 2);
    const tell = (step: number) =>
      game.tellNews?.(momentAt(step), ["Mia", "Tom"]);
    expect(tell(endsAt - 1)).toBe("");
    expect(tell(endsAt)).toBe("Das Radio ist weg. Mia war’s zuerst klar.");
    game.update({
      ...solved,
      solution: {
        change: "SWAPPED",
        places: [0, 2],
        before: ["RADIO", "FISH"],
        points: [0, 0],
      },
    });
    expect(tell(endsAt)).toBe(
      "Das Radio und der Fisch haben getauscht. Keiner hat’s gemerkt.",
    );
  });
});
