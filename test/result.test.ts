import { describe, expect, test, vi } from "vitest";
import type { Result } from "../src/server/hub.ts";
import { awardScore, mostCash, turfScore } from "../src/server/session.ts";
import { rules } from "../src/shared/board.ts";
import type { RoundCount } from "../src/shared/messages.ts";
import { startLocalSession } from "./local.ts";

/** Hundreds of whole games take a while on a busy computer. */
vi.setConfig({ testTimeout: 30_000 });

type Options = Parameters<typeof startLocalSession>[0];

/** A running session, after which only the end is missing. */
function startGame(options: Options, rounds: RoundCount = 5) {
  const game = startLocalSession(options);
  game.session.setRounds("Mia", rounds);
  // The result does not depend on it, but simulating hundreds of sessions does.
  game.session.setTempo("Mia", "BRISK");
  // Hundreds of sessions, and none of them needs time to read.
  game.session.setTempo("Mia", "BRISK");
  expect(game.session.start("Mia")).toBe(true);
  return game;
}

function playersIn(result: Result | undefined) {
  if (result?.outcome !== "COMPLETED") throw new Error("There is no result");
  return result.players;
}

/** What the final board says about a player, without any bots. */
function readBoard(game: ReturnType<typeof startGame>, playerId: string) {
  const { board } = game.phaseFor(playerId, "FINISHED");
  const cash = board.figures[board.you]?.cash ?? NaN;
  const turfs = board.turfs.filter(({ owner }) => owner === board.you);
  const awards = (board.awards ?? []).filter(({ figures }) =>
    figures.includes(board.you),
  );
  // A watchtower makes two out of one.
  const towers = turfs.filter(({ isExtended }) => isExtended);
  const ownCount = turfs.length + towers.length;
  return { cash, ownCount, turfCount: ownCount + awards.length };
}

function scoreOf({
  ownCount,
  turfCount,
  cash,
}: ReturnType<typeof readBoard>): number {
  return turfScore * ownCount + awardScore * (turfCount - ownCount) + cash;
}

describe("the result for the hub", () => {
  test("ranks people by turfs with awards, then without, then by cash, and never names a bot", () => {
    let tieCount = 0;
    let bestBotCount = 0;
    for (let seed = 0; seed < 600; seed++) {
      // Mostly many, because ties are rare.
      const players = [6, 6, 5, 4, 4, 3, 2][seed % 7] ?? 6;
      const game = startGame({ players, seed });
      game.playToTheEnd();
      const ranked = playersIn(game.results[0]);
      expect(ranked).toHaveLength(players);
      const boards = ranked.map(({ playerId }) => readBoard(game, playerId));
      ranked.forEach((player, position) => {
        const own = boards[position];
        if (!own) throw new Error("Everybody has a figure");
        const better = boards.filter(
          (other) =>
            (other.turfCount - own.turfCount ||
              other.ownCount - own.ownCount ||
              other.cash - own.cash) > 0,
        );
        expect(player).toEqual({
          playerId: player.playerId,
          placement: 1 + better.length,
          score: scoreOf(own),
          finished: true,
        });
      });
      const placements = ranked.map(({ placement }) => placement);
      if (new Set(placements).size < players) tieCount++;
      const { ranking } = game.phaseFor("Mia", "FINISHED");
      if (ranking[0]?.bot) bestBotCount++;
    }
    // Otherwise, the cases that matter most did not occur.
    expect(tieCount).toBeGreaterThan(0);
    expect(bestBotCount).toBeGreaterThan(0);
  });

  test("the score puts nobody before somebody who has the better placement", () => {
    const { mostFigures, startCash, payouts, roundChoices } = rules;
    const { cashPadGain, teamPayouts } = rules;
    // If everybody shares the first place, everybody gets the most.
    const perRound =
      Math.max(...payouts.flat()) + cashPadGain + teamPayouts.winner;
    const perFigure = startCash + Math.max(...roundChoices) * perRound;
    expect(mostFigures * perFigure).toBeLessThan(mostCash);
    // An award is less than a turf that somebody paid, but two are more than one.
    expect(turfScore - awardScore).toBeGreaterThanOrEqual(mostCash);
    const { awardCount } = rules;
    expect(awardCount * awardScore - (awardCount - 1) * turfScore).toBe(
      mostCash,
    );
  });

  test.each([
    { players: 4, joined: ["Mia", "Tom"], missing: ["Jonas", "Lena"] },
    {
      players: 6,
      joined: ["Mia", "Tom", "Paul"],
      missing: ["Ida", "Jonas", "Lena"],
    },
  ])("puts those who never came last, of $players", (options) => {
    const { joined, missing } = options;
    let successfulBots = 0;
    for (let seed = 0; seed < 20; seed++) {
      const game = startGame({ ...options, seed });
      game.playToTheEnd();
      const ranked = playersIn(game.results[0]);
      const absent = ranked.filter(({ playerId }) =>
        missing.includes(playerId),
      );
      const placement = joined.length + 1;
      for (const player of absent) {
        const { playerId } = player;
        const expected = { playerId, placement, score: 0, finished: false };
        expect(player).toEqual(expected);
      }
      expect(absent).toHaveLength(missing.length);
      const others = ranked.filter((player) => !absent.includes(player));
      expect(others.every((other) => other.placement < placement)).toBe(true);
      expect(others.every(({ finished }) => finished)).toBe(true);
      const { ranking } = game.phaseFor("Mia", "FINISHED");
      const last = ranking.slice(-missing.length).map(({ name }) => name);
      expect(last.toSorted()).toEqual(missing);
      const best = Math.max(...ranking.map(({ turfCount }) => turfCount));
      if ((ranking[0]?.turfCount ?? 0) < best) successfulBots++;
    }
    expect(successfulBots).toBeGreaterThan(0);
  });

  test("keeps the place of someone who left, but says so", () => {
    const game = startGame({ players: 6, seed: 3 });
    game.pass(30);
    game.session.disconnect("Jonas");
    game.playToTheEnd();
    const ranked = playersIn(game.results[0]);
    expect(ranked.map(({ finished }) => finished)).toEqual([
      true,
      false,
      true,
      true,
      true,
      true,
    ]);
    expect(ranked[1]?.score).toBe(scoreOf(readBoard(game, "Jonas")));
    expect(ranked.map(({ placement }) => placement).toSorted()).toEqual([
      1, 2, 3, 4, 5, 6,
    ]);
    const { ranking } = game.phaseFor("Mia", "FINISHED");
    expect(ranking.find(({ name }) => name === "Jonas")).toMatchObject({
      joined: true,
      finished: false,
      placement: ranked[1]?.placement,
    });
  });

  test("counts whoever came back in time or reloads right at the end", () => {
    const joined = ["Mia", "Jonas", "Tom", "Ida", "Paul"];
    const game = startGame({ players: 6, joined });
    game.pass(20);
    game.session.disconnect("Jonas");
    game.pass(20);
    // Lena only shows up now and gets the figure a bot had so far.
    game.come("Lena");
    game.session.connect("Jonas");
    const isLastGame = () => {
      const { board } = game.phaseFor("Mia", "PLAYING");
      return board.round === 5 && board.phase === "PAD";
    };
    game.playToTheEnd(isLastGame);
    game.playToTheEnd(() => {
      game.session.disconnect("Mia");
      game.session.connect("Mia");
      return false;
    });
    const ranked = playersIn(game.results[0]);
    expect(ranked).toHaveLength(6);
    expect(ranked.every(({ finished }) => finished)).toBe(true);
  });

  test("also counts if everyone leaves shortly before the end", () => {
    const game = startGame({ players: 2 });
    game.playToTheEnd(() => {
      const { round, order, turn } = game.phaseFor("Mia", "PLAYING").board;
      return round === 5 && turn?.figure === order.at(-1);
    });
    game.session.disconnect("Mia");
    game.session.disconnect("Jonas");
    game.pass(59);
    expect(playersIn(game.results[0])).toMatchObject([
      { finished: false },
      { finished: false },
    ]);
  });

  test("is sent once, and nothing changes afterwards", () => {
    const game = startGame({ players: 2 });
    game.playToTheEnd();
    const { ranking } = game.phaseFor("Mia", "FINISHED");
    game.session.disconnect("Mia");
    game.session.disconnect("Jonas");
    game.pass(120);
    game.session.shutDown();
    expect(game.results).toHaveLength(1);
    expect(game.phaseFor("Mia", "FINISHED").ranking).toEqual(ranking);
  });
});

describe("the ranking on the screen", () => {
  test("shows bots without a placement, where they ended up", () => {
    const game = startGame({ players: 2, seed: 2 });
    game.playToTheEnd();
    const { ranking } = game.phaseFor("Jonas", "FINISHED");
    expect(ranking).toHaveLength(4);
    const scores = ranking.map(({ turfCount, awardCount, cash }) =>
      scoreOf({ turfCount, ownCount: turfCount - awardCount, cash }),
    );
    expect(scores).toEqual(scores.toSorted((a, b) => b - a));
    for (const { bot, placement } of ranking) {
      expect(placement === undefined).toBe(bot);
    }
    const people = ranking.filter(({ bot }) => !bot);
    expect(people.map(({ placement }) => placement)).toEqual([1, 2]);
    expect(ranking.filter(({ you }) => you)).toMatchObject([{ name: "Jonas" }]);
    const { players } = game.session.viewFor("Jonas");
    for (const { figure, character, name } of ranking) {
      expect(players[figure]).toMatchObject({ figure, character, name });
    }
  });
});

describe("a running game is aborted", () => {
  test("if nobody is there for a minute, no matter how far the bots get", () => {
    // The bots need more than a minute for 12 rounds.
    const game = startGame({ players: 2 }, 12);
    game.pass(10);
    game.session.disconnect("Mia");
    game.pass(10);
    game.session.disconnect("Jonas");
    game.pass(59);
    expect(game.phaseFor("Mia", "PLAYING").board.round).toBeGreaterThan(1);
    game.pass(6);
    expect(game.results).toEqual([
      { outcome: "ABORTED", reason: "Niemand war mehr da" },
    ]);
    game.pass(300);
    expect(game.results).toHaveLength(1);
  });

  test("but not if one of them stays", () => {
    const game = startGame({ players: 2 });
    game.session.disconnect("Jonas");
    game.playToTheEnd();
    expect(playersIn(game.results[0])).toMatchObject([
      { finished: true },
      { finished: false },
    ]);
  });

  test("if the hub ends it, without a result", () => {
    const game = startGame({ players: 2 });
    game.session.shutDown();
    game.pass(300);
    expect(game.phaseFor("Mia", "ABORTED").reason).not.toBe("");
    expect(game.results).toEqual([]);
  });
});
