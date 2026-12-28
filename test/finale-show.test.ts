import { describe, expect, test } from "vitest";
import { countPaid, planCoins } from "../src/client/minigames/finale/coins.ts";
import { FinaleShow } from "../src/client/minigames/finale/finale-show.ts";
import { writeHeadline } from "../src/client/minigames/finale/headline.ts";
import type { ContestView } from "../src/shared/contest.ts";

const ending: ContestView = {
  game: "shredder",
  phase: "RANKING",
  remainingMs: 6800,
  finaleSteps: 204,
  countdownSteps: 90,
  figures: [4, 0, 2],
  ranking: [[2], [4], [0]],
  prizes: [6, 3, 10],
};

function startShow() {
  let now = 1000;
  const show = new FinaleShow(() => now);
  return { show, waitUntil: (milliseconds: number) => (now = milliseconds) };
}

describe("the clock of the end", () => {
  test("does not run before the game is decided", () => {
    const { show } = startShow();
    show.follow({ ...ending, phase: "PLAYING" }, 1000);
    expect(show.moment).toBeUndefined();
    expect(show.hasReached("stageAt")).toBe(false);
    expect(show.countPaid(0)).toBe(0);
  });

  test("counts from the first view of the end, whatever comes later", () => {
    const { show, waitUntil } = startShow();
    show.follow(ending, 1000);
    expect(show.moment).toMatchObject({ seconds: 0, groups: [[2], [0], [1]] });
    waitUntil(3000);
    // Somebody is ready, so the server says it again.
    show.follow({ ...ending, remainingMs: 4800, unready: [4] }, 3000);
    expect(show.moment?.seconds).toBeCloseTo(2);
    expect(show.hasReached("stageAt")).toBe(true);
    expect(show.hasReached("paidAt")).toBe(false);
    expect(show.countPaid(2)).toBe(0);
    waitUntil(9000);
    expect([0, 1, 2].map((position) => show.countPaid(position))).toEqual([
      6, 3, 10,
    ]);
  });

  test("whoever comes late joins in the middle", () => {
    const { show } = startShow();
    show.follow({ ...ending, remainingMs: 2800 }, 1000);
    expect(show.moment?.seconds).toBeCloseTo(4);
  });
});

describe("the headline", () => {
  const names = ["Mia", "Jonas", "Lena", "Tom", "Ben"];
  const contenders = names.map((name, figure) => ({
    figure,
    name,
    character: figure,
  }));
  const verdicts = { winner: "Noch am Stück", others: "Salat" };
  const write = (groups: number[][], own = -1, options = {}) =>
    writeHeadline(groups, { contenders, own, verdicts, ...options });

  test("names whoever won, and the own player in person", () => {
    const groups = [[1], [0], [2, 3]];
    expect(write(groups)).toEqual({
      title: "Jonas gewinnt",
      verdict: "Noch am Stück",
      team: undefined,
    });
    expect(write(groups, 0).title).toBe("Jonas gewinnt");
    expect(write(groups, 1).title).toBe("Du gewinnst!");
    expect(write([[0, 3], [1]]).title).toBe("Mia und Tom gewinnen");
  });

  test("says which side it was", () => {
    const side = { task: "", keys: [] };
    const teams = [
      { ...side, name: "Kran", positions: [0] },
      { ...side, name: "Die Bande", positions: [1, 2, 3, 4] },
    ];
    const groups = [[1, 2, 3, 4], [0]];
    // Nobody reads four names.
    expect(write(groups, 0, { teams })).toMatchObject({
      title: "Die Mehrheit gewinnt",
      team: "Die Bande",
    });
    expect(write(groups, 2, { teams }).title).toBe("Ihr gewinnt!");
    expect(write(groups.toReversed(), 2, { teams })).toMatchObject({
      title: "Mia gewinnt",
      team: "Kran",
    });
  });

  test("a draw has a word of its own, if the game knows one", () => {
    const groups = [[0, 1]];
    expect(write(groups, 0)).toEqual({
      title: "Unentschieden",
      verdict: "Noch am Stück",
    });
    const draw = "Nehmen sich nichts";
    const { verdict } = write(groups, 0, { verdicts: { ...verdicts, draw } });
    expect(verdict).toBe(draw);
  });
});

describe("the coins", () => {
  test("everybody gets as many as they have earned, one by one", () => {
    const prizes = [10, 1, 0, 6];
    const coins = planCoins(prizes, 1.3);
    const countAt = (seconds: number) =>
      prizes.map((_, position) => countPaid(coins, position, seconds));
    expect(countAt(0)).toEqual([0, 0, 0, 0]);
    expect(countAt(0.5)).toEqual([1, 1, 0, 1]);
    const [most = 0, least, , some = 0] = countAt(0.8);
    expect(most).toBeGreaterThan(1);
    expect(least).toBe(1);
    expect(some).toBeLessThan(6);
    expect(countAt(1.31)).toEqual(prizes);
  });

  test("in a duel, they come from whoever lost it", () => {
    const coins = planCoins([-3, 3], 1);
    expect(coins).toHaveLength(3);
    expect(coins.every(({ from, to }) => from === 0 && to === 1)).toBe(true);
    // Gone from here, and not yet there.
    expect(countPaid(coins, 0, 0.1)).toBe(-1);
    expect(countPaid(coins, 1, 0.1)).toBe(0);
    expect([0, 1].map((one) => countPaid(coins, one, 1.1))).toEqual([-3, 3]);
  });

  test("without a prize, nothing flies", () => {
    expect(planCoins([0, 0], 1)).toEqual([]);
  });
});
