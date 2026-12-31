import { beforeAll, describe, expect, test } from "vitest";
import { Match } from "../src/server/match.ts";
import { countTurfs, type BoardEvent } from "../src/shared/board.ts";
import { createRandom } from "../src/shared/random.ts";
import { startStandIn } from "./stand-in.ts";

const sessionCount = 300;
const figureCount = 4;
const figures = [0, 1, 2, 3];

/** What is left of a session in which bots win their minigames by lot. */
function play(seed: number) {
  let now = 0;
  const match = new Match({
    playerIds: figures.map(() => undefined),
    rounds: 8,
    random: createRandom(seed),
    startContest: startStandIn,
    pace: 1,
    now,
  });
  const events: BoardEvent[] = [];
  while (!match.standings) {
    match.advance((now += 100));
    events.push(...match.takeEvents());
  }
  const winnings = figures.map((figure) =>
    events
      .filter((event) => event.type === "PAID_OUT")
      .filter((event) => event.figure === figure)
      .reduce((sum, { amount }) => sum + amount, 0),
  );
  const { turfs } = match.viewFor(0).board;
  const cash = match.standings.map((standing) => standing.cash);
  const worths = figures.map((figure) => countTurfs(turfs, figure));
  const scores = worths.map((worth, figure) => 1000 * worth + cash[figure]!);
  return {
    cash,
    worths,
    winnings,
    winners: figures.filter(
      (figure) => match.standings?.[figure]?.placement === 1,
    ),
    winnersWithoutAwards: figures.filter(
      (figure) => scores[figure] === Math.max(...scores),
    ),
    towerCount: events.filter(({ type }) => type === "TURF_EXTENDED").length,
    takeoverCount: events.filter(({ type }) => type === "TURF_TAKEN_OVER")
      .length,
    tollCount: events.filter(({ type }) => type === "TOLL_PAID").length,
    stewCount: events.filter(({ type }) => type === "STEW_STARTED").length,
  };
}

/**
 * The numbers of the rules in PLAN.md come from thousands of sessions. This is
 * a coarse net, which holds if somebody changes a price without measuring.
 */
describe("among bots, over eight rounds", () => {
  let sessions: ReturnType<typeof play>[] = [];
  beforeAll(() => {
    sessions = Array.from({ length: sessionCount }, (_, seed) => play(seed));
  }, 60_000);

  const average = (valueOf: (session: ReturnType<typeof play>) => number) =>
    sessions.reduce((sum, session) => sum + valueOf(session), 0) / sessionCount;
  const sum = (values: readonly number[]) =>
    values.reduce((total, value) => total + value, 0);
  /** How many sessions this figure wins, where a shared one is only a part. */
  const winShareOf = (
    findFigure: (session: ReturnType<typeof play>) => number,
  ) =>
    average((session) =>
      session.winners.includes(findFigure(session))
        ? 1 / session.winners.length
        : 0,
    );

  test("cash is there to be spent", () => {
    // About five of it come from the last minigame, after the last turn. One more
    // is left since there is no turf right after the start.
    expect(average(({ cash }) => sum(cash) / figureCount)).toBeLessThan(19);
    expect(average(({ worths }) => sum(worths) / figureCount)).toBeGreaterThan(
      3,
    );
    expect(average(({ towerCount }) => towerCount)).toBeGreaterThan(2);
  });

  test("nearly everybody still has a turf in the end", () => {
    const share = average(
      ({ worths }) =>
        worths.filter((worth) => worth === 0).length / figureCount,
    );
    expect(share).toBeLessThan(0.03);
  });

  test("turfs change hands, and nobody walks for free", () => {
    expect(average(({ takeoverCount }) => takeoverCount)).toBeGreaterThan(4);
    expect(average(({ tollCount }) => tollCount)).toBeGreaterThan(6);
  });

  test("a stew is neither rare nor the normal case", () => {
    const count = average(({ stewCount }) => stewCount);
    expect(count).toBeGreaterThan(2);
    expect(count).toBeLessThan(4);
    const usual = average(({ stewCount }) =>
      stewCount >= 1 && stewCount <= 5 ? 1 : 0,
    );
    expect(usual).toBeGreaterThan(0.85);
  });

  test("minigames matter, but whoever is bad at them may still win", () => {
    const best = winShareOf(({ winnings }) =>
      winnings.indexOf(Math.max(...winnings)),
    );
    const worst = winShareOf(({ winnings }) =>
      winnings.indexOf(Math.min(...winnings)),
    );
    expect(best).toBeGreaterThan(0.38);
    expect(best).toBeLessThan(0.6);
    expect(worst).toBeGreaterThan(0.04);
  });

  test("awards change the winner now and then", () => {
    const share = average(({ winners, winnersWithoutAwards }) =>
      winners.join() === winnersWithoutAwards.join() ? 0 : 1,
    );
    expect(share).toBeGreaterThan(0.1);
    expect(share).toBeLessThan(0.28);
  });

  test.each(figures)("figure %i has no advantage", (figure) => {
    const share = winShareOf(() => figure);
    expect(share).toBeGreaterThan(0.17);
    expect(share).toBeLessThan(0.33);
  });
});
