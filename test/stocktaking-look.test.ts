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
    place: 0,
    before: "RADIO",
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

  test("counts points only once the page shows who was right", () => {
    const game = stocktaking.start(solved, 2);
    const read = (step: number) =>
      pawns.map((_, position) => game.readScore?.(position, momentAt(step)));
    expect(read(endsAt - 1)).toEqual([{ value: 0 }, { value: 1 }]);
    expect(read(endsAt)).toEqual([{ value: 3 }, { value: 1 }]);
  });

  test("tells once who was wrong, and never too early", () => {
    const game = stocktaking.start(solved, 2);
    const tell = (step: number, before: number) =>
      game.findHappenings?.(momentAt(step), momentAt(before));
    expect(tell(endsAt - 1, endsAt - 2)).toEqual([]);
    expect(tell(endsAt, endsAt - 1)).toEqual([
      { kind: "LOSE", position: 1, text: "Daneben!" },
    ]);
    expect(tell(endsAt + 1, endsAt)).toEqual([]);
  });

  test("has a title that hides nothing in the shelf", () => {
    // More than that takes a second line, right in front of the first bay.
    expect(stocktaking.motto.length).toBeLessThan(40);
  });

  test("never points to the answer", () => {
    expect(stocktaking.start(solved, 2).findTarget).toBeUndefined();
  });

  test("says where somebody stands once that matters", () => {
    const game = stocktaking.start(details, 2);
    const describeAll = (moment: Moment) =>
      pawns.map((_, position) => game.describePawn(position, moment));
    expect(describeAll(momentAt(40))).toEqual([
      "merkt sich was",
      "merkt sich was",
    ]);
    expect(describeAll(momentAt(reopensAt + 5))).toEqual([
      "vor Fach 1",
      "vor Fach 3",
    ]);
    game.update(solved);
    expect(describeAll(momentAt(endsAt))).toEqual([
      "hat’s gewusst",
      "stand daneben",
    ]);
  });

  test("tells what to do, what to look for and how much time is left", () => {
    const game = stocktaking.start(details, 2);
    const read = (step: number) => game.readMeter(momentAt(step));
    expect(
      [40, closedAt, endsAt - 45, endsAt].map((step) => read(step).value),
    ).toEqual(["Merken!", "Zu!", "1,5", "Stopp!"]);
    // The first round is about something new, the second one about a gap.
    expect(read(40).caption).toBe("Gleich ist was anderes drin!");
    expect(read(reopensAt).caption).toBe("Was ist neu?");
    game.update({ ...details, round: { number: 1, startsAt: 20 } });
    expect(read(40).caption).toBe("Gleich fehlt was!");
    expect(read(reopensAt).caption).toBe("Was fehlt?");
  });

  test("tells before what will happen, and afterwards what it was", () => {
    const game = stocktaking.start(solved, 2);
    const tell = (step: number) =>
      game.tellNews?.(momentAt(step), ["Mia", "Tom"]);
    expect(tell(40)).toBe("Gleich ist was anderes drin!");
    expect(tell(closedAt)).toBe("");
    expect(tell(endsAt - 1)).toBe("Was ist neu? Lauf hin!");
    expect(tell(endsAt)).toBe("Das Radio ist weg. Mia war’s zuerst klar.");
    game.update({
      ...solved,
      round: { number: 2, startsAt: 20 },
      solution: {
        change: "REPLACED",
        place: 2,
        before: "FISH",
        points: [0, 0],
      },
    });
    expect(tell(40)).toBe(
      "Letzte Runde, zählt doppelt. Gleich ist was anderes drin!",
    );
    expect(tell(endsAt)).toBe(
      "Der Fisch ist ausgetauscht. Keiner hat’s gemerkt.",
    );
  });
});

test("in the demo, the star is right and first, and somebody is wrong", () => {
  for (const figureCount of [2, 3, 4, 5, 6]) {
    for (const own of [-1, 0, figureCount - 1]) {
      const demo = stocktaking.demo?.start(figureCount, own);
      if (!demo) throw new Error("There is no demo");
      const { rules, steer, length, star } = demo;
      let { pawns } = rules;
      for (let step = 1; step <= length; step++) {
        pawns = rules.step(pawns, steer(pawns, step), step);
      }
      const { solution } = rules.details as StocktakingDetails;
      const points = solution?.points ?? [];
      expect(points[star]).toBe(3);
      expect(points.filter((earned) => earned === 3)).toHaveLength(1);
      expect(points).toContain(0);
    }
  }
});
