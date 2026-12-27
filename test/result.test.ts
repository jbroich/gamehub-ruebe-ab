import { describe, expect, test } from "vitest";
import type { Result } from "../src/server/hub.ts";
import type { RoundCount } from "../src/shared/messages.ts";
import { startLocalSession } from "./local.ts";

type Options = Parameters<typeof startLocalSession>[0];

/** A running session, after which only the end is missing. */
function startGame(options: Options, rounds: RoundCount = 5) {
  const game = startLocalSession(options);
  game.session.setRounds("Mia", rounds);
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
  return { cash, turfCount: turfs.length };
}

describe("the result for the hub", () => {
  test("ranks people by turfs, then by cash, and never names a bot", () => {
    let tieCount = 0;
    let bestBotCount = 0;
    for (let seed = 0; seed < 600; seed++) {
      // Mostly four, because ties are rare.
      const players = [4, 4, 4, 3, 2][seed % 5] ?? 4;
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
            other.turfCount > own.turfCount ||
            (other.turfCount === own.turfCount && other.cash > own.cash),
        );
        expect(player).toEqual({
          playerId: player.playerId,
          placement: 1 + better.length,
          score: 1000 * own.turfCount + own.cash,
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

  test("puts those who never came last, whatever their bots won", () => {
    let successfulBots = 0;
    for (let seed = 0; seed < 20; seed++) {
      const joined = ["Mia", "Tom"];
      const game = startGame({ players: 4, joined, seed });
      game.playToTheEnd();
      const ranked = playersIn(game.results[0]);
      const missing = { placement: 3, score: 0, finished: false };
      expect(ranked[1]).toEqual({ playerId: "Jonas", ...missing });
      expect(ranked[2]).toEqual({ playerId: "Lena", ...missing });
      const others = [ranked[0]?.placement, ranked[3]?.placement];
      expect(others.toSorted()).toEqual([1, others.includes(2) ? 2 : 1]);
      const { ranking } = game.phaseFor("Mia", "FINISHED");
      expect(
        ranking
          .slice(2)
          .map(({ name }) => name)
          .toSorted(),
      ).toEqual(["Jonas", "Lena"]);
      const best = Math.max(...ranking.map(({ turfCount }) => turfCount));
      if ((ranking[0]?.turfCount ?? 0) < best) successfulBots++;
    }
    expect(successfulBots).toBeGreaterThan(0);
  });

  test("keeps the place of someone who left, but says so", () => {
    const game = startGame({ players: 3, seed: 3 });
    game.pass(30);
    game.session.disconnect("Jonas");
    game.playToTheEnd();
    const ranked = playersIn(game.results[0]);
    expect(ranked.map(({ finished }) => finished)).toEqual([true, false, true]);
    const { turfCount, cash } = readBoard(game, "Jonas");
    expect(ranked[1]?.score).toBe(1000 * turfCount + cash);
    expect(ranked.map(({ placement }) => placement).toSorted()).toEqual([
      1, 2, 3,
    ]);
    const { ranking } = game.phaseFor("Mia", "FINISHED");
    expect(ranking.find(({ name }) => name === "Jonas")).toMatchObject({
      joined: true,
      finished: false,
      placement: ranked[1]?.placement,
    });
  });

  test("counts whoever came back in time or reloads right at the end", () => {
    const game = startGame({ players: 3, joined: ["Mia", "Jonas"] });
    game.pass(20);
    game.session.disconnect("Jonas");
    game.pass(20);
    // Lena only shows up now and gets the figure a bot had so far.
    game.come("Lena");
    game.session.connect("Jonas");
    const isLastGame = () => {
      const { board } = game.phaseFor("Mia", "PLAYING");
      return board.round === 5 && board.phase === "PADS";
    };
    game.playToTheEnd(isLastGame);
    game.playToTheEnd(() => {
      game.session.disconnect("Mia");
      game.session.connect("Mia");
      return false;
    });
    const ranked = playersIn(game.results[0]);
    expect(ranked.map(({ finished }) => finished)).toEqual([true, true, true]);
  });

  test("also counts if everyone leaves shortly before the end", () => {
    const game = startGame({ players: 2 });
    game.playToTheEnd(() => game.phaseFor("Mia", "PLAYING").board.round === 5);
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
    const scores = ranking.map(
      ({ turfCount, cash }) => 1000 * turfCount + cash,
    );
    expect(scores).toEqual(scores.toSorted((a, b) => b - a));
    for (const { bot, placement } of ranking) {
      expect(placement === undefined).toBe(bot);
    }
    const people = ranking.filter(({ bot }) => !bot);
    expect(people.map(({ placement }) => placement)).toEqual([1, 2]);
    expect(ranking.filter(({ you }) => you)).toMatchObject([{ name: "Jonas" }]);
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
