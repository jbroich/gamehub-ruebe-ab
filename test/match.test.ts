import { describe, expect, test } from "vitest";
import type { StartContest } from "../src/server/contest.ts";
import { Match } from "../src/server/match.ts";
import { createContestStarter } from "../src/server/minigames/starter.ts";
import { minigames } from "../src/server/minigames/list.ts";
import { standInMs, startStandIn } from "./stand-in.ts";
import {
  pauseMs,
  isShowEvent,
  rules,
  tempos,
  waitMsOf,
  watchMs,
  type BoardEvent,
} from "../src/shared/board.ts";
import { introLimitMs } from "../src/shared/messages.ts";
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
    { timeout: 60_000 },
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
        const contests = events.filter(
          ({ type }) =>
            type === "DUEL_STARTED" ||
            type === "STEW_STARTED" ||
            type === "MINIGAME_STARTED",
        );
        const showMs = events
          .filter(isShowEvent)
          .reduce((sum, event) => sum + waitMsOf(event), 0);
        const lastRound = { type: "ROUND_STARTED", round: rounds } as const;
        const lastRoundMs = waitMsOf({ ...lastRound, isLast: true });
        const duels = events.filter(({ type }) => type === "DUEL_STARTED");
        const stews = events.filter(({ type }) => type === "STEW_STARTED");
        const stewMs =
          watchMs.STEW_STARTED + watchMs.PAID_OUT + (pauseMs.PAID_OUT ?? 0);
        const turnsMs =
          length -
          contests.length * standInMs -
          duels.length * watchMs.DUEL_STARTED -
          stews.length * stewMs -
          figureCount * watchMs.TURF_DEALT -
          lastRoundMs -
          showMs;
        lengths.push(turnsMs / rounds);
      }
      // Nobody stands still: besides its minigames, stews, duels, first turfs and show, a game
      // takes less than eleven seconds per figure and round, and not even the
      // slowest one of all takes much more than two more. Close-ups are a part of that.
      const average = lengths.reduce((sum, one) => sum + one, 0) / 1000;
      expect(average).toBeLessThan(11_000 * figureCount);
      expect(Math.max(...lengths)).toBeLessThan(13_000 * figureCount);
      // Six of them own almost half of all turfs before the first turn.
      expect(claimCount).toBeGreaterThan(5 * lengths.length);
    },
  );

  test("every turn says what happened on its pad, even if nothing did", () => {
    const outcomes = new Set<BoardEvent["type"] | undefined>();
    for (let seed = 0; seed < 80; seed++) {
      // Only a long game leads bots back to a turf of their own.
      const game = startMatch({ playerIds: four, rounds: 12, seed });
      let latest: BoardEvent["type"] | undefined;
      game.passUntil(() => {
        for (const { type } of game.match.takeEvents()) {
          const isNext = type === "TURN_STARTED" || type === "MINIGAME_STARTED";
          const isOver = isNext && latest !== "ROUND_STARTED";
          if (isOver && latest !== "TURF_DEALT") outcomes.add(latest);
          latest = type;
        }
        return game.match.standings !== undefined;
      });
    }
    expect(outcomes).toEqual(
      new Set([
        "CASH_FOUND",
        "TURF_CLAIMED",
        "TURF_EXTENDED",
        "TURF_TAKEN_OVER",
        "TURF_BARRED",
        "OWN_TURF_VISITED",
        "TURF_TOO_EXPENSIVE",
        "PASSED",
        "STEW_LEFTOVERS",
        // After a stew, everybody is paid.
        "PAID_OUT",
        "ITEM_BOUGHT",
        "KIOSK_USELESS",
        "SWAPPED",
        "TRAPPED",
        "DUEL_WON",
      ]),
    );
  });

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
      const deciding = () => board().turn?.deciding;
      passUntil(() => deciding() === "DIE");
      const moment = passUntil(() => deciding() !== "DIE");
      expect(moment).toBeGreaterThanOrEqual(500);
      expect(moment).toBeLessThanOrEqual(1100);
      moments.add(moment);
    }
    expect(moments.size).toBeGreaterThan(4);
  });

  test.each([4, 6])(
    "need at most eleven seconds for a turn on average, with %i figures",
    (figureCount) => {
      const turns: number[] = [];
      for (let seed = 0; seed < 60; seed++) {
        // All games end at once here, they have a pace of their own.
        const { match, pass } = startMatch({
          playerIds: nobody(figureCount),
          rounds: 8,
          seed,
        });
        let turn: { ms: number; hasGame: boolean } | undefined;
        while (!match.standings) {
          pass(0.1);
          if (turn) turn.ms += 100;
          for (const { type } of match.takeEvents()) {
            if (type === "DUEL_STARTED" || type === "STEW_STARTED") {
              if (turn) turn.hasGame = true;
            }
            if (type !== "TURN_STARTED" && type !== "MINIGAME_STARTED") {
              continue;
            }
            if (turn && !turn.hasGame) turns.push(turn.ms);
            turn =
              type === "TURN_STARTED" ? { ms: 0, hasGame: false } : undefined;
          }
        }
      }
      expect(turns.length).toBeGreaterThan(60 * 8 * figureCount * 0.8);
      const sum = turns.reduce((total, ms) => total + ms, 0);
      expect(sum / turns.length).toBeLessThan(11_000);
      // Nobody has to sit through a turn that never ends, either. Whoever pays
      // on the way sees a close-up every time, and a moving van goes to two places.
      expect(Math.max(...turns)).toBeLessThan(30_000);
    },
  );
});

describe("a bot in the place of a player", () => {
  test("only decides while the player is away", () => {
    const { match, board, pass, passUntil } = startMatch();
    passUntil(() => board().decision !== undefined);
    pass(4);
    expect(board().decision?.kind).toBe("DIE");
    match.setAway(0, true);
    pass(0.4);
    // Back before the bot has made up its mind.
    match.setAway(0, false);
    pass(4);
    expect(board().phase).toBe("ROLL");
    expect(board().decision?.kind).toBe("DIE");
    match.setAway(0, true);
    pass(1.3);
    expect(board().phase).toBe("WALK");
  });

  test("begins with anybody, and not always with whoever is the host", () => {
    const { startContest } = createContests("MINIGAME");
    const starters = Array.from({ length: 200 }, (_, seed) => {
      const match = new Match({
        playerIds: ["mia", undefined, undefined, undefined],
        rounds: 5,
        random: createRandom(seed),
        startContest,
        pace: 1,
        now: 0,
      });
      return match.viewFor(0).board.order[0];
    });
    for (const figure of [0, 1, 2, 3]) {
      const share = starters.filter((starter) => starter === figure).length;
      expect(share).toBeGreaterThan(30);
    }
  });

  test("does not change whose turn it is", () => {
    const { match, board, passUntil } = startMatch();
    const events: BoardEvent[] = [];
    passUntil(() => board().decision !== undefined);
    match.setAway(0, true);
    passUntil(() => {
      events.push(...match.takeEvents());
      return board().round === 2;
    });
    const turns = events.filter((event) => event.type === "TURN_STARTED");
    const turnsOf = (first: number) =>
      [0, 1, 2, 3].map((place) => (first + place) % 4);
    const starter = turns[0]?.figure ?? NaN;
    const round = turnsOf(starter);
    const next = turnsOf(starter + 1);
    expect(turns.map(({ figure }) => figure)).toEqual([...round, next[0]]);
    // The second round goes on without them until it is their turn again.
    match.setAway(0, false);
    passUntil(() => board().decision !== undefined);
    expect(board()).toMatchObject({
      round: 2,
      order: next,
      turn: { figure: 0, deciding: "DIE" },
    });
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
    pass((watchMs.PAID_OUT + (pauseMs.PAID_OUT ?? 0)) / 1000);
    expect(board()).toMatchObject({ round: 2, phase: "ROLL" });
    const gains = board().figures.map(
      ({ cash }, figure) => cash - (before[figure] ?? 0),
    );
    expect(gains).toEqual([4, 1, 8, 4]);
  });

  test("promises exactly what a duel is worth in the end", () => {
    const { contests, startContest } = createContests("DUEL");
    const { match, board, pass, passUntil } = startMatch({
      playerIds: four,
      rounds: 12,
      startContest,
    });
    const cashOf = (figure: number) => board().figures[figure]?.cash ?? 0;
    passUntil(() => match.room !== undefined);
    const contest = contests.at(-1);
    const [winner = 0, loser = 0] = contest?.view.figures ?? [];
    if (contest) contest.view.prizes = [rules.duelStake, -rules.duelStake];
    const before = [cashOf(winner), cashOf(loser)];
    const promised = match.viewFor(0).contest?.prizes;
    contest?.end([[winner], [loser]]);
    pass(0.1);
    const now = [cashOf(winner), cashOf(loser)];
    const gains = now.map((cash, index) => cash - (before[index] ?? 0));
    expect(promised).toEqual(gains);
  });

  test("with teams starts in the middle of a round and survives a reload", () => {
    const { match, board, pass, passUntil } = startMatch({
      playerIds: ["mia", "jonas", undefined, undefined],
      startContest: createContestStarter(),
      seed: 5,
    });
    const events: BoardEvent[] = [];
    /** Whoever is asked takes the first option, so that nobody waits long. */
    const play = () => {
      for (const figure of [0, 1]) {
        const { decision } = match.viewFor(figure).board;
        const [option] = decision?.options ?? [];
        if (decision && option !== undefined) {
          match.decide(figure, decision.kind, option);
        }
        if (board().game?.kind !== "STEW") match.setReady(figure);
      }
      events.push(...match.takeEvents());
      return board().game?.kind === "STEW";
    };
    passUntil(play);
    const start = events.findLastIndex(({ type }) => type === "STEW_STARTED");
    const [stew, drawn] = events.slice(start);
    const leader = board().turn?.figure;
    expect(stew).toEqual({ type: "STEW_STARTED", figure: leader });
    if (drawn?.type !== "TEAMS_DRAWN") throw new Error("There are no teams");
    expect(drawn.teams?.[0]).toContain(leader);
    // Whoever reloads the page gets all of it again.
    const { contest } = match.viewFor(1);
    expect(contest?.phase).toBe("EXPLAINING");
    expect(contest?.figures.toSorted()).toEqual([0, 1, 2, 3]);
    expect(contest?.figures.toSorted()).toEqual(drawn.teams?.flat().toSorted());

    // Somebody is gone for a moment, and is not waited for.
    match.setReady(0);
    pass(0.1);
    expect(match.viewFor(0).contest?.phase).toBe("EXPLAINING");
    match.setAway(1, true);
    passUntil(() => match.room !== undefined);
    match.setAway(1, false);
    expect(match.viewFor(1).contest?.game).toBe(contest?.game);
    match.setAway(0, true);
    match.setAway(1, true);
    passUntil(() => match.viewFor(1).contest === undefined);
    const paid = match.takeEvents().filter(({ type }) => type === "PAID_OUT");
    expect(paid).toHaveLength(4);
    const { round, order } = board();
    passUntil(() => board().turn?.figure !== leader);
    // The round goes on, or it ends with the game for everybody.
    const next = order[order.indexOf(leader ?? -1) + 1];
    expect(board()).toMatchObject({ round, ...(next && { phase: "ROLL" }) });
    expect(board().turn?.figure).toBe(next);
  });

  test("with a mole in it tells nobody who that is", () => {
    const { match, passUntil } = startMatch({
      playerIds: four,
      seed: 2,
      rounds: 12,
      startContest: createContestStarter({
        games: minigames.filter(({ id }) => id === "mole"),
      }),
    });
    const drawn: BoardEvent[] = [];
    passUntil(() => {
      drawn.push(
        ...match.takeEvents().filter(({ type }) => type === "TEAMS_DRAWN"),
      );
      return drawn.length > 0;
    });
    expect(drawn).toEqual([
      { type: "TEAMS_DRAWN", figure: match.viewFor(0).board.turn?.figure },
    ]);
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
  passUntil(() => board().decision !== undefined);
  const before = board().decision?.remainingMs ?? 0;
  expect(before).toBeGreaterThan(tempos.BRISK.firstDecisionLimitMs - 1000);
  pass(5);
  expect(board().decision?.remainingMs).toBe(before - 5000);
  passUntil(() => board().phase === "WALK");
});

describe("the explanation before the first round", () => {
  function start(playerIds: (string | undefined)[]) {
    let now = 0;
    const match = new Match({
      playerIds,
      rounds: 5,
      random: createRandom(1),
      startContest: createContests().startContest,
      pace: 1,
      hasIntro: true,
      now,
    });
    const pass = (seconds: number) => match.advance((now += seconds * 1000));
    return { match, pass, intro: () => match.viewFor(0).intro };
  }

  test("is over once every person has read it", () => {
    const { match, pass, intro } = start(["mia", "jonas", undefined]);
    pass(1);
    expect(intro()).toEqual({
      remainingMs: introLimitMs - 1000,
      unready: [0, 1],
    });
    match.setReady(0);
    pass(1);
    expect(intro()?.unready).toEqual([1]);
    expect(match.takeEvents()).toEqual([]);
    // Nobody waits for somebody who is not there.
    match.setAway(1, true);
    pass(1);
    expect(intro()).toBeUndefined();
    expect(match.takeEvents().map(({ type }) => type)).toEqual([
      "ROUND_STARTED",
      "TURF_DEALT",
    ]);
  });

  test("does not take longer than its limit, and no time of the first turn", () => {
    const { match, pass, intro } = start(["mia", undefined]);
    pass(introLimitMs / 1000 - 0.1);
    expect(intro()).toBeDefined();
    pass(0.1);
    expect(intro()).toBeUndefined();
    expect(match.viewFor(0).board).toMatchObject({ round: 1, phase: "ROLL" });
    expect(match.viewFor(0).board.turn?.dice).toBeUndefined();
  });

  test("is not for bots", () => {
    const { pass, intro } = start([undefined, undefined]);
    pass(0.1);
    expect(intro()).toBeUndefined();
  });
});
