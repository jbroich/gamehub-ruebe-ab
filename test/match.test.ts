import { describe, expect, test } from "vitest";
import type { StartContest } from "../src/server/contest.ts";
import { Match } from "../src/server/match.ts";
import { startStandIn } from "./stand-in.ts";
import { rules, type BoardEvent } from "../src/shared/board.ts";
import { createRandom } from "../src/shared/random.ts";
import { createContests } from "./contests.ts";
import { Ledger } from "./ledger.ts";

/** Only bots. */
const nobody = (figureCount: number) =>
  Array.from({ length: figureCount }, () => undefined);
const four = nobody(4);

function startMatch({
  playerIds = ["mia", undefined, undefined, undefined],
  rounds = 5,
  seed = 1,
  pace = 1,
  startContest = createContests().startContest,
}: {
  playerIds?: (string | undefined)[];
  rounds?: (typeof rules.roundChoices)[number];
  seed?: number;
  pace?: number;
  startContest?: StartContest;
} = {}) {
  let now = 0;
  const random = createRandom(seed);
  const match = new Match({
    playerIds,
    rounds,
    random,
    startContest,
    pace,
    now,
  });
  function passUntil(isReached: () => boolean) {
    const startedAt = now;
    while (!isReached()) {
      if (now > startedAt + 3_600_000) throw new Error("This never happens");
      match.advance((now += 100));
    }
    return now - startedAt;
  }
  return {
    match,
    passUntil,
    pass: (seconds: number) => {
      const end = now + seconds * 1000;
      passUntil(() => now >= end);
    },
    board: (figure = 0) => match.viewFor(figure).board,
  };
}

describe("bots among themselves", () => {
  test.each([4, 6])(
    "play a thousand games with %i figures to the end",
    { timeout: 30_000 },
    (figureCount) => {
      const lengths: number[] = [];
      let claimCount = 0;
      for (let seed = 0; seed < 1000; seed++) {
        const rounds = rules.roundChoices[seed % 3] ?? 5;
        const game = startMatch({
          playerIds: nobody(figureCount),
          rounds,
          seed,
          startContest: startStandIn,
        });
        const ledger = new Ledger(game.board());
        const events: BoardEvent[] = [];
        const length = game.passUntil(() => {
          events.push(...game.match.takeEvents());
          return game.match.standings !== undefined;
        });
        for (const event of events) ledger.add(event);
        claimCount += events.filter(
          ({ type }) => type === "TURF_CLAIMED",
        ).length;
        const cash = game.board().figures.map((figure) => figure.cash);
        expect(ledger.cash).toEqual(cash);
        expect(game.match.standings?.map((one) => one.cash)).toEqual(cash);
        expect(cash).toHaveLength(figureCount);
        expect(events.at(-1)?.type).toBe("FINISHED");
        lengths.push(length / rounds);
      }
      // Nobody stands still: ten seconds per figure and round, including the
      // stand-in. The pads take effect one after the other.
      expect(Math.max(...lengths)).toBeLessThan(10_000 * figureCount);
      expect(claimCount).toBeGreaterThan(figureCount * lengths.length);
    },
  );

  test("the same seed leads to the same game", () => {
    const [one, other] = [1, 2].map(() => {
      const game = startMatch({ playerIds: four, startContest: startStandIn });
      game.passUntil(() => game.match.standings !== undefined);
      return game.match.takeEvents();
    });
    expect(one).toEqual(other);
  });

  test("take a moment to think, and never the same one", () => {
    const moments = new Set<number>();
    for (let seed = 0; seed < 20; seed++) {
      const { board, passUntil } = startMatch({ playerIds: four, seed });
      const moment = passUntil(() => !board().figures[0]?.deciding);
      expect(moment).toBeGreaterThanOrEqual(700);
      expect(moment).toBeLessThanOrEqual(2300);
      moments.add(moment);
    }
    expect(moments.size).toBeGreaterThan(5);
  });
});

describe("a bot in the place of a player", () => {
  test("only decides while the player is away", () => {
    const { match, board, pass } = startMatch();
    pass(10);
    expect(board().phase).toBe("ROLL");
    match.setAway(0, true);
    pass(0.5);
    // Back before the bot has made up its mind.
    match.setAway(0, false);
    pass(9);
    expect(board().phase).toBe("ROLL");
    expect(board().decision?.kind).toBe("DIE");
    match.setAway(0, true);
    pass(2.5);
    expect(board().phase).toBe("WALK");
  });

  test("plays minigames, but the contest always knows who may return", () => {
    const { contests, startContest } = createContests("MINIGAME");
    const playerIds = ["mia", undefined, "jonas", undefined];
    const { match, passUntil } = startMatch({ playerIds, startContest });
    match.setAway(0, true);
    match.setAway(2, true);
    passUntil(() => match.room !== undefined);
    const contest = contests.at(-1);
    expect(contest?.contestants).toEqual(
      playerIds.map((playerId, figure) => ({ figure, playerId })),
    );
    expect(contest?.assignments).toEqual([
      { figure: 0, playerId: undefined },
      { figure: 2, playerId: undefined },
    ]);
    match.setAway(2, false);
    match.setAway(2, false);
    expect(contest?.assignments.slice(2)).toEqual([
      { figure: 2, playerId: "jonas" },
    ]);
  });
});

describe("a contest", () => {
  test("is visible until its ranking pays out", () => {
    const { contests, startContest } = createContests("MINIGAME");
    const { match, board, passUntil, pass } = startMatch({
      playerIds: four,
      startContest,
    });
    passUntil(() => match.room !== undefined);
    expect(match.viewFor(1).contest).toMatchObject({
      game: "test",
      figures: [0, 1, 2, 3],
    });
    match.takeEvents();
    const before = board().figures.map(({ cash }) => cash);
    pass(60);
    expect(board().round).toBe(1);

    contests.at(-1)?.end([[2], [0, 3], [1]]);
    pass(0.1);
    expect(match.viewFor(1).contest).toBeUndefined();
    expect(match.room).toBeUndefined();
    expect(board()).toMatchObject({ round: 2, phase: "ROLL" });
    const gains = board().figures.map(
      ({ cash }, figure) => cash - (before[figure] ?? 0),
    );
    expect(gains).toEqual([6, 1, 10, 6]);
  });

  test("that ranks the wrong figures is a mistake, not a draw", () => {
    const { contests, startContest } = createContests("MINIGAME");
    const { match, passUntil, pass } = startMatch({
      playerIds: four,
      startContest,
    });
    passUntil(() => match.room !== undefined);
    contests.at(-1)?.end([[0], [1]]);
    expect(() => pass(0.1)).toThrow("other figures");
  });
});

test("a faster pace leaves people the time to think", () => {
  const slow = startMatch({ playerIds: four });
  const fast = startMatch({ playerIds: four, pace: 10 });
  const isOver = ({ match }: typeof slow) => match.standings !== undefined;
  const slowLength = slow.passUntil(() => isOver(slow));
  const fastLength = fast.passUntil(() => isOver(fast));
  expect(fastLength).toBeLessThan(slowLength / 5);

  const { board, pass, passUntil } = startMatch({ pace: 10 });
  expect(board().decision?.remainingMs).toBe(rules.pickLimitMs);
  pass(10);
  expect(board().decision?.remainingMs).toBe(rules.pickLimitMs - 10_000);
  passUntil(() => board().phase === "WALK");
});
