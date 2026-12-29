import { describe, expect, test } from "vitest";
import type { Contestant, StartContest } from "../src/server/contest.ts";
import {
  findDurations,
  leastRankingSteps,
  longestGameSteps,
  returnMs,
} from "../src/server/minigames/frame.ts";
import { minigames } from "../src/server/minigames/list.ts";
import type {
  Minigame,
  MinigameKind,
} from "../src/server/minigames/minigame.ts";
import { createContestStarter } from "../src/server/minigames/starter.ts";
import type { GameRequest } from "../src/shared/board.ts";
import { findCount, openingSteps } from "../src/shared/minigames/countdown.ts";
import {
  createPawn,
  hasFallen,
  idle,
  movePawns,
  stepMs,
  type Arena,
  type Input,
  stepsPerSecond,
} from "../src/shared/movement.ts";
import { countSmallerTeam } from "../src/shared/minigames/teams.ts";
import { createRandom } from "../src/shared/random.ts";

const plane: Arena = { halfWidth: 9, halfDepth: 9, edge: "WALL" };

/**
 * A second game, made up for these tests: whoever jumps first loses, and the
 * others share the victory. The frame has never heard of it.
 */
function createStaringContest(
  id = "staring",
  kind: MinigameKind = "EVERYONE",
  figureCounts = [2, 3, 4, 5, 6],
): Minigame {
  return {
    id,
    kind,
    figureCounts,
    create({ figureCount, random }) {
      const everybody = Array.from({ length: figureCount }, (_, i) => i);
      const mood = random();
      let losers: number[] = [];
      return {
        rules: {
          pawns: everybody.map((position) => createPawn(2 * position, 0)),
          get details() {
            return { mood, isTense: losers.length === 0 };
          },
          step: (pawns, inputs) => {
            const moved = movePawns(pawns, inputs, plane);
            if (losers.length === 0) {
              losers = everybody.filter((index) => (moved[index]?.y ?? 0) > 0);
            }
            return moved;
          },
          get isOver() {
            return losers.length > 0;
          },
          rank: () =>
            [
              everybody.filter((position) => !losers.includes(position)),
              losers,
            ].filter(({ length }) => length > 0),
        },
        createBot: ({ position }) => {
          return (_, step) => ({ ...idle, jump: step === 40 + position });
        },
      };
    },
  };
}

const ids = ["mia", "jonas", "lena", "tom", "ida", "paul"];

function startContest({
  games = [createStaringContest()] as readonly Minigame[],
  figures = [0, 1, 2, 3],
  kind = "MINIGAME" as GameRequest["kind"],
  seed = 1,
  bots = [] as number[],
  /** Without it, all players are ready after the usual time. */
  hasReaders = false,
} = {}) {
  const contestants = figures.map((figure): Contestant => ({
    figure,
    playerId: bots.includes(figure) ? undefined : ids[figure],
  }));
  const contest = createContestStarter({ games })({
    request: { kind, figures },
    contestants,
    random: createRandom(seed),
    now: 5000,
  });
  let now = 5000;
  return {
    contest,
    pass(ms: number) {
      const readyAt = 5000 + explanationMs;
      if (!hasReaders && now < readyAt && now + ms >= readyAt) {
        contest.advance(readyAt);
        for (const figure of figures) contest.setReady?.(figure);
      }
      now += ms;
      contest.advance(now);
    },
    passSteps(count: number) {
      for (; count > 0; count--) contest.advance((now += stepMs));
    },
  };
}

const { explanationMs, countdownSteps, rankingSteps, botRankingSteps } =
  findDurations("EVERYONE", { isKnown: false, hasPlayers: true });
/** So that rounding does not decide which step was the last one. */
const spareMs = stepMs / 2;

describe("the frame", () => {
  test("leads from the explanation to the ranking", () => {
    const { contest, pass, passSteps } = startContest({ bots: [0, 1, 2, 3] });
    const { countdownSteps } = contest.view;
    expect(contest.room).toBeUndefined();
    expect(contest.view).toEqual({
      game: "staring",
      phase: "EXPLAINING",
      remainingMs: explanationMs,
      countdownSteps,
      unready: [],
      figures: [0, 1, 2, 3],
      details: { mood: expect.any(Number) as number, isTense: true },
    });
    pass(explanationMs - 1);
    expect(contest.view).toMatchObject({ phase: "EXPLAINING", remainingMs: 1 });

    pass(1 + spareMs);
    expect(contest.view.phase).toBe("COUNTDOWN");
    expect(contest.view.remainingMs).toBeCloseTo(countdownSteps * stepMs);
    const waiting = contest.room?.pawns;
    passSteps(countdownSteps - 1);
    expect(contest.view.phase).toBe("COUNTDOWN");
    passSteps(1);
    expect(contest.room?.pawns).toEqual(waiting);
    expect(contest.view.phase).toBe("PLAYING");
    expect(contest.view.remainingMs).toBeCloseTo(longestGameSteps * stepMs);

    // The first bot jumps in step 40.
    passSteps(39);
    expect(contest.view.phase).toBe("PLAYING");
    expect(contest.view.ranking).toBeUndefined();
    passSteps(1);
    expect(contest.view).toMatchObject({
      phase: "RANKING",
      ranking: [[1, 2, 3], [0]],
      // Three share the victory, and nobody is second.
      prizes: [1, 8, 8, 8],
      finaleSteps: botRankingSteps,
      details: { isTense: false },
    });
    expect(contest.view.remainingMs).toBeCloseTo(botRankingSteps * stepMs);

    passSteps(botRankingSteps - 1);
    expect(contest.ranking).toBeUndefined();
    passSteps(1);
    expect(contest.ranking).toEqual([[1, 2, 3], [0]]);
    expect(contest.view.remainingMs).toBe(0);
  });

  test("bots stop once it is over, like everybody else", () => {
    const { contest, pass, passSteps } = startContest({ bots: [0, 1, 2, 3] });
    const { countdownSteps } = contest.view;
    pass(explanationMs + spareMs);
    // The first bot jumps in step 40, the others wanted to jump right after it.
    passSteps(countdownSteps + 40);
    expect(contest.view.phase).toBe("RANKING");
    for (let step = 0; step < 30; step++) {
      passSteps(1);
      const heights = contest.room?.pawns.map(({ y }) => y).slice(1);
      expect(heights).toEqual([0, 0, 0]);
    }
  });

  test("ends a game that does not end by itself", () => {
    const { contest, pass, passSteps } = startContest();
    pass(explanationMs + spareMs);
    passSteps(countdownSteps + longestGameSteps - 1);
    expect(contest.view.phase).toBe("PLAYING");
    passSteps(1);
    expect(contest.view.phase).toBe("RANKING");
    expect(contest.view.ranking).toEqual([[0, 1, 2, 3]]);
  });

  test("lets bots say when exactly they pressed a key", () => {
    const heard: (number | undefined)[] = [];
    const game: Minigame = {
      id: "reaction",
      kind: "EVERYONE",
      figureCounts: [4],
      create: () => ({
        rules: {
          pawns: [0, 1, 2, 3].map((position) => createPawn(2 * position, 0)),
          details: undefined,
          step: (pawns, inputs) => {
            heard.push(inputs[0]?.seenStep);
            return [...pawns];
          },
          isOver: false,
          rank: () => [[0, 1, 2, 3]],
        },
        createBot: () => (_, step) =>
          step === 3 ? { ...idle, seenStep: 2.4 } : idle,
      }),
    };
    const { pass, passSteps } = startContest({ games: [game], bots: [0] });
    pass(explanationMs + spareMs);
    passSteps(countdownSteps + 4);
    // In the steps of the game, like everything the rules get to know.
    expect(heard.map((seen) => seen?.toFixed(1))).toEqual([
      undefined,
      undefined,
      "2.4",
      undefined,
    ]);
  });

  test("lets nobody move before the start", () => {
    const { contest, pass, passSteps } = startContest();
    pass(explanationMs + spareMs);
    const page = contest.room?.open("jonas");
    const run = (count: number, input: Partial<Input>) => {
      for (; count > 0; count--) {
        const step = (contest.room?.step ?? 0) + 1;
        page?.receive({ ...idle, ...input, step, seenStep: step });
        passSteps(1);
      }
    };
    run(countdownSteps, { x: 1, jump: true });
    expect(contest.room?.pawns[1]).toEqual(createPawn(2, 0));
    run(10, { x: 1 });
    expect(contest.room?.pawns[1]?.x).toBeGreaterThan(2);
  });

  test("nobody misses the countdown while the process is stopped", () => {
    const { contest, pass } = startContest();
    pass(explanationMs + 60_000);
    expect(contest.view.phase).toBe("COUNTDOWN");
  });

  test("speaks of figures, no matter which ones take part", () => {
    const { contest, pass, passSteps } = startContest({
      figures: [3, 1],
      bots: [1],
    });
    pass(explanationMs + spareMs);
    passSteps(countdownSteps + 50);
    // The only bot has the second pawn.
    expect(contest.view.figures).toEqual([3, 1]);
    expect(contest.view.ranking).toEqual([[3], [1]]);
  });
});

describe("the end", () => {
  /** Plays until the only bot loses, and everybody else has to see it. */
  function playToTheEnd(bots: number[]) {
    const round = startContest({ bots });
    round.pass(explanationMs + spareMs);
    round.passSteps(countdownSteps + 40 + Math.min(...bots));
    expect(round.contest.view.phase).toBe("RANKING");
    return round;
  }

  test("takes its time as long as a player looks at it", () => {
    const { contest, passSteps } = playToTheEnd([2]);
    // They were ready to begin, but that was long ago.
    expect(contest.view.unready).toEqual([0, 1, 3]);
    expect(contest.view.finaleSteps).toBe(rankingSteps);
    expect(rankingSteps).toBeGreaterThan(botRankingSteps);
    contest.setReady?.(0);
    contest.setReady?.(3);
    passSteps(rankingSteps - 1);
    expect(contest.view.unready).toEqual([1]);
    expect(contest.ranking).toBeUndefined();
    passSteps(1);
    expect(contest.ranking).toBeDefined();
  });

  test("is over as soon as nobody wants to see more", () => {
    const { contest, passSteps } = playToTheEnd([2]);
    passSteps(leastRankingSteps + 10);
    for (const figure of [0, 1, 3]) contest.setReady?.(figure);
    expect(contest.ranking).toBeDefined();
    // A page that comes late still knows how long it would have taken.
    expect(contest.view.finaleSteps).toBe(rankingSteps);
  });

  test("shows at least who won, even to whoever still hits the keys", () => {
    const { contest, passSteps } = playToTheEnd([2]);
    for (const figure of [0, 1, 3]) contest.setReady?.(figure);
    passSteps(leastRankingSteps - 1);
    expect(contest.ranking).toBeUndefined();
    passSteps(1);
    expect(contest.ranking).toBeDefined();
  });

  test("does not wait for whoever leaves in the middle of it", () => {
    const { contest, passSteps } = playToTheEnd([1, 2]);
    passSteps(leastRankingSteps);
    contest.setReady?.(3);
    expect(contest.ranking).toBeUndefined();
    contest.assign({ figure: 0, playerId: undefined });
    expect(contest.ranking).toBeDefined();
  });
});

describe("the explanation", () => {
  const { patienceMs } = findDurations("EVERYONE", {
    isKnown: false,
    hasPlayers: true,
  });

  test("ends as soon as the last player is ready", () => {
    const { contest, pass } = startContest({ bots: [2], hasReaders: true });
    expect(contest.view.unready).toEqual([0, 1, 3]);
    pass(explanationMs);
    for (const figure of [0, 3, 0, 2]) contest.setReady?.(figure);
    pass(1000);
    expect(contest.view).toMatchObject({ phase: "EXPLAINING", unready: [1] });
    expect(contest.view.remainingMs).toBe(patienceMs - explanationMs - 1000);
    contest.setReady?.(1);
    pass(1);
    expect(contest.view.phase).toBe("COUNTDOWN");
    expect(contest.view).not.toHaveProperty("unready");
  });

  test("does not wait forever for somebody who sleeps", () => {
    const { contest, pass } = startContest({ hasReaders: true });
    for (const figure of [0, 1, 2]) contest.setReady?.(figure);
    pass(patienceMs - 1);
    expect(contest.view.phase).toBe("EXPLAINING");
    pass(1);
    expect(contest.view.phase).toBe("COUNTDOWN");
  });

  test("waits neither for bots nor for players who leave", () => {
    const { contest, pass } = startContest({ bots: [2, 3], hasReaders: true });
    contest.setReady?.(0);
    pass(500);
    expect(contest.view.phase).toBe("EXPLAINING");
    contest.assign({ figure: 1, playerId: undefined });
    pass(1);
    expect(contest.view.phase).toBe("COUNTDOWN");
  });

  test("gives whoever watches the time to read, if only bots are left", () => {
    const { contest, pass } = startContest({ bots: [1, 2, 3] });
    pass(1000);
    contest.assign({ figure: 0, playerId: undefined });
    expect(contest.view.remainingMs).toBe(explanationMs - 1000);
  });

  test("does not end for somebody who does not take part", () => {
    const { contest, pass } = startContest({
      figures: [0, 1],
      hasReaders: true,
    });
    contest.setReady?.(3);
    pass(1);
    expect(contest.view.unready).toEqual([0, 1]);
  });
});

describe("whoever practices", () => {
  const { patienceMs, practiceMs } = findDurations("EVERYONE", {
    isKnown: false,
    hasPlayers: true,
  });

  test("gets more time, but the others never wait longer than that", () => {
    const { contest, pass } = startContest({ bots: [2], hasReaders: true });
    pass(20_000);
    contest.setPracticing?.(1, true);
    contest.setReady?.(0);
    contest.setReady?.(3);
    expect(contest.view).toMatchObject({
      phase: "EXPLAINING",
      unready: [1],
      practicing: [1],
      remainingMs: practiceMs - 20_000,
    });
    pass(practiceMs - 20_000 - 1);
    // Beginning once more does not help.
    contest.setPracticing?.(1, false);
    contest.setPracticing?.(1, true);
    expect(contest.view.phase).toBe("EXPLAINING");
    pass(1);
    expect(contest.view.phase).toBe("COUNTDOWN");
    expect(contest.view).not.toHaveProperty("practicing");
    expect(practiceMs).toBeLessThanOrEqual(90_000);
  });

  test("gets it neither for others who are ready nor for bots", () => {
    const { contest, pass } = startContest({ bots: [2], hasReaders: true });
    contest.setPracticing?.(0, true);
    contest.setPracticing?.(2, true);
    contest.setReady?.(0);
    // Whoever is ready may go on for as long as somebody else reads.
    expect(contest.view).toMatchObject({ practicing: [0], unready: [1, 3] });
    expect(contest.view.remainingMs).toBe(patienceMs);
    contest.setReady?.(1);
    contest.setReady?.(3);
    pass(1);
    expect(contest.view.phase).toBe("COUNTDOWN");
  });

  test("still has some time to read afterwards", () => {
    const { contest, pass } = startContest({ hasReaders: true });
    contest.setPracticing?.(1, true);
    pass(10_000);
    contest.setPracticing?.(1, false);
    expect(contest.view.remainingMs).toBe(patienceMs - 10_000);
    contest.setPracticing?.(1, true);
    pass(50_000);
    contest.setPracticing?.(1, false);
    expect(contest.view.remainingMs).toBe(returnMs);
    contest.setPracticing?.(1, true);
    pass(practiceMs - 60_000 - 5000);
    contest.setPracticing?.(1, false);
    expect(contest.view.remainingMs).toBe(5000);
  });

  test("does not keep anybody waiting after leaving", () => {
    const { contest, pass } = startContest({ bots: [2, 3], hasReaders: true });
    contest.setPracticing?.(1, true);
    contest.setReady?.(0);
    pass(60_000);
    contest.assign({ figure: 1, playerId: undefined });
    pass(1);
    expect(contest.view.phase).toBe("COUNTDOWN");
  });

  test("has less time in a duel, and changes nothing by only watching", () => {
    const duel = findDurations("DUEL", { isKnown: false, hasPlayers: true });
    const { contest } = startContest({
      games: [createStaringContest("duel", "DUEL", [2])],
      kind: "DUEL",
      figures: [0, 1],
      hasReaders: true,
    });
    contest.setPracticing?.(3, true);
    expect(contest.view).not.toHaveProperty("practicing");
    expect(contest.view.remainingMs).toBe(duel.patienceMs);
    contest.setPracticing?.(1, true);
    expect(contest.view.remainingMs).toBe(duel.practiceMs);
    expect(duel.practiceMs).toBeLessThan(practiceMs);
  });

  test("changes nothing any more once the game runs", () => {
    const { contest, pass } = startContest();
    pass(explanationMs + spareMs);
    contest.setPracticing?.(1, true);
    expect(contest.view).not.toHaveProperty("practicing");
  });
});

describe("a duel takes less time", () => {
  const everyone = [createStaringContest()];
  const duels = [createStaringContest("duel", "DUEL", [2])];
  const pair = [
    { figure: 0, playerId: "mia" },
    { figure: 1, playerId: "jonas" },
  ];
  const bots = pair.map(({ figure }) => ({ figure, playerId: undefined }));
  const start = (starter: StartContest, contestants: Contestant[]) =>
    starter({
      request: { kind: "DUEL", figures: contestants.map((one) => one.figure) },
      contestants,
      random: createRandom(1),
      now: 0,
    }).view;

  test("from the explanation to the ranking", () => {
    const usual = findDurations("EVERYONE", {
      isKnown: false,
      hasPlayers: false,
    });
    // Whoever knows a large minigame may still want to breathe before it.
    expect(
      findDurations("EVERYONE", { isKnown: true, hasPlayers: false }),
    ).toEqual(usual);
    const first = findDurations("DUEL", { isKnown: false, hasPlayers: false });
    const known = findDurations("DUEL", { isKnown: true, hasPlayers: false });
    expect(first.explanationMs).toBeLessThan(usual.explanationMs);
    expect(first.countdownSteps).toBe(usual.countdownSteps);
    expect(first.rankingSteps).toBeLessThan(usual.rankingSteps);
    expect(known.explanationMs).toBeLessThan(first.explanationMs);
    expect(known.patienceMs).toBeLessThan(first.patienceMs);
    // The board needs two seconds to show who challenges whom. After that,
    // everybody has to see the first half of the example at least.
    expect(first.explanationMs).toBeGreaterThanOrEqual(2000 + 7000);
    expect(known.explanationMs).toBeGreaterThanOrEqual(2000 + 4000);
  });

  test("and two bots only take long until everybody has seen it", () => {
    const first = findDurations("DUEL", {
      isKnown: false,
      hasPlayers: false,
    }).explanationMs;
    const known = findDurations("DUEL", {
      isKnown: true,
      hasPlayers: false,
    }).explanationMs;
    const starter = createContestStarter({ games: [...everyone, ...duels] });
    expect(start(starter, bots).remainingMs).toBe(first);
    expect(start(starter, bots).remainingMs).toBe(known);
    expect(start(starter, bots).remainingMs).toBe(known);
  });

  test("and with a player, there is time to find the own figure", () => {
    for (const kind of ["EVERYONE", "DUEL"] as const) {
      const [player, bot] = [true, false].map(
        (hasPlayers) =>
          findDurations(kind, { isKnown: false, hasPlayers }).countdownSteps,
      ) as [number, number];
      // Nobody counts during the first moment, and then every number is there
      // for a whole second.
      const seconds = bot / stepsPerSecond;
      expect(findCount(player / stepsPerSecond, player)).toBeUndefined();
      const numbers = Array.from({ length: player }, (_, step) =>
        findCount((player - step) / stepsPerSecond, player),
      );
      expect(numbers.filter((count) => count === undefined)).toHaveLength(
        openingSteps,
      );
      for (let count = 1; count <= seconds; count++) {
        const shown = numbers.filter((other) => other === count);
        expect(shown).toHaveLength(stepsPerSecond);
      }
      expect(numbers).not.toContain(seconds + 1);
    }
  });

  test("and every page learns how long the countdown is", () => {
    const { countdownSteps } = findDurations("DUEL", {
      isKnown: false,
      hasPlayers: false,
    });
    const { contest, passSteps, pass } = startContest({
      games: duels,
      kind: "DUEL",
      figures: [0, 1],
      bots: [0, 1],
    });
    expect(contest.view.countdownSteps).toBe(countdownSteps);
    pass(contest.view.remainingMs + spareMs);
    passSteps(countdownSteps - 1);
    expect(contest.view.phase).toBe("COUNTDOWN");
    passSteps(1);
    expect(contest.view.phase).toBe("PLAYING");
    // The first bot jumps in step 40 of the game, however long it had to wait.
    passSteps(39);
    expect(contest.view.phase).toBe("PLAYING");
    passSteps(1);
    expect(contest.view.phase).toBe("RANKING");
  });
});

describe("a bot", () => {
  const shredder = minigames.find(({ id }) => id === "shredder");
  if (!shredder) throw new Error("There is no minigame");

  test("takes over at any time and gives back, without a jump", () => {
    const { contest, pass, passSteps } = startContest({ games: [shredder] });
    // Away from the beginning, before there even is a room.
    contest.assign({ figure: 2, playerId: undefined });
    pass(explanationMs + spareMs);
    const { room } = contest;
    if (!room) throw new Error("There is no room");
    let page = room.open("mia");
    let previous = room.pawns;
    let widest = 0;
    const run = (count: number, x = 0) => {
      for (; count > 0; count--) {
        const step = room.step + 1;
        page.receive({ ...idle, x, z: 1, step, seenStep: step });
        passSteps(1);
        room.pawns.forEach((pawn, position) => {
          const before = previous[position] ?? pawn;
          const moved = Math.hypot(pawn.x - before.x, pawn.z - before.z);
          if (!hasFallen(pawn)) widest = Math.max(widest, moved);
        });
        previous = room.pawns;
      }
    };
    run(countdownSteps + 40);
    // Nobody steers the other two, so only the bot still runs.
    expect(room.pawns[2]?.z).toBeGreaterThan((room.pawns[1]?.z ?? 0) + 3);

    page.close();
    contest.assign({ figure: 0, playerId: undefined });
    contest.assign({ figure: 0, playerId: undefined });
    run(60);
    expect(hasFallen(room.pawns[0] as (typeof previous)[number])).toBe(false);

    page = room.open("mia");
    contest.assign({ figure: 0, playerId: "mia" });
    run(20, -1);
    expect(room.pawns[0]?.facingX).toBeLessThan(0);
    // Whoever was away from the beginning can still come back.
    contest.assign({ figure: 2, playerId: "lena" });
    expect(() => room.open("lena")).not.toThrow();
    // No step is longer than a shove against the belt.
    expect(widest).toBeLessThan(0.5);
  });

  test("changes nothing if its figure does not take part", () => {
    const { contest } = startContest({ figures: [0, 1], kind: "DUEL" });
    contest.assign({ figure: 3, playerId: undefined });
    expect(contest.view.figures).toEqual([0, 1]);
  });
});

test("the same seed leads to the same contest, however time passes", () => {
  const figures = [0, 1, 2, 3, 4, 5];
  const play = (intervalMs: number) => {
    const { contest, pass } = startContest({
      games: minigames,
      figures,
      bots: figures,
      seed: 4,
    });
    while (!contest.ranking) pass(intervalMs);
    return { details: contest.view.details, ranking: contest.ranking };
  };
  expect(play(10)).toEqual(play(700));
  expect(play(10).ranking.flat().toSorted()).toEqual(figures);
});

describe("drawing a game", () => {
  const everyone = ["a", "b", "c", "d"].map((id) => createStaringContest(id));
  const duels = ["x", "y"].map((id) => createStaringContest(id, "DUEL", [2]));

  function draw(games: readonly Minigame[], requests: GameRequest[]) {
    const start = createContestStarter({ games });
    const random = createRandom(6);
    return requests.map(
      (request) =>
        start({
          request,
          contestants: request.figures.map((figure) => ({
            figure,
            playerId: undefined,
          })),
          random,
          now: 0,
        }).view.game,
    );
  }
  const forAll: GameRequest = { kind: "MINIGAME", figures: [0, 1, 2, 3] };
  const duel: GameRequest = { kind: "DUEL", figures: [2, 0] };

  test("no game returns before all others had their turn", () => {
    const drawn = draw(
      [...everyone, ...duels],
      Array.from({ length: 80 }, () => forAll),
    );
    const orders = new Set<string>();
    for (let from = 0; from < drawn.length; from += 4) {
      const order = drawn.slice(from, from + 4);
      expect(order.toSorted()).toEqual(["a", "b", "c", "d"]);
      orders.add(order.join());
    }
    expect(orders.size).toBeGreaterThan(5);
    drawn.forEach((id, index) => expect(id).not.toBe(drawn[index - 1]));
  });

  test("duels are drawn from the duels, and do not mix with the others", () => {
    const drawn = draw(
      [...everyone, ...duels],
      Array.from({ length: 20 }, (_, index) => (index % 2 ? duel : forAll)),
    );
    const drawnDuels = drawn.filter((_, index) => index % 2);
    for (let from = 0; from < drawnDuels.length; from += 2) {
      const pair = drawnDuels.slice(from, from + 2);
      expect(pair.toSorted()).toEqual(["x", "y"]);
    }
    expect(drawn.filter((_, index) => index % 2 === 0)).not.toContain("x");
  });

  test("without duels, two figures play a game for everyone", () => {
    expect(draw(everyone.slice(0, 1), [duel, forAll])).toEqual(["a", "a"]);
  });

  test("only games for that many figures come into question", () => {
    const games = [createStaringContest("crowd", "EVERYONE", [4]), ...everyone];
    const forTwo: GameRequest = { kind: "MINIGAME", figures: [0, 1] };
    const drawn = draw(
      games,
      Array.from({ length: 20 }, () => forTwo),
    );
    expect(drawn).not.toContain("crowd");
    expect(() => draw([games[0] as Minigame], [forTwo])).toThrow();
  });

  test("teams only play a stew, and everybody else the end of a round", () => {
    const pairs = ["p", "q"].map((id) =>
      createStaringContest(id, "EVEN_TEAMS", [4, 6]),
    );
    const bosses = ["r", "s"].map((id) =>
      createStaringContest(id, "UNEVEN_TEAMS", [4, 6]),
    );
    const stew: GameRequest = { ...forAll, kind: "STEW", leader: 1 };
    const drawn = draw(
      [...everyone, ...pairs, ...bosses, ...duels],
      Array.from({ length: 80 }, (_, index) => (index % 2 ? stew : forAll)),
    );
    // Both kinds take turns, and nothing returns before all had theirs.
    for (const [rest, names] of [
      [0, "abcd"],
      [1, "pqrs"],
    ] as const) {
      const own = drawn.filter((_, index) => index % 2 === rest);
      for (let from = 0; from < own.length; from += 4) {
        const order = own.slice(from, from + 4);
        expect(order.toSorted().join("")).toBe(names);
      }
      own.forEach((id, index) => expect(id).not.toBe(own[index - 1]));
    }
  });

  test("whoever has no game of the right kind plays another one", () => {
    const boss = createStaringContest("boss", "UNEVEN_TEAMS", [4, 6]);
    const forFive = { figures: [0, 1, 2, 3, 4], leader: 1 };
    const stew: GameRequest = { kind: "STEW", ...forFive };
    expect(draw([...everyone, boss], [stew])).not.toContain("boss");
    // On the practice page, there is nothing but a single one.
    expect(draw([boss], [forAll, forAll])).toEqual(["boss", "boss"]);
  });

  test("there is a game for every number of figures", () => {
    for (const figureCount of [2, 3, 4, 5, 6]) {
      const figures = Array.from({ length: figureCount }, (_, i) => i);
      expect(() => draw(minigames, [{ ...forAll, figures }])).not.toThrow();
    }
  });

  test("the list names every game only once", () => {
    const listed = minigames.map(({ id }) => id);
    expect(new Set(listed).size).toBe(listed.length);
  });
});

describe("teams", () => {
  /** Who has the pawns of which contest, one contest after the other. */
  function drawTeams(kind: MinigameKind, figureCount: number, count: number) {
    const games = ["one", "two"].map((id) => createStaringContest(id, kind));
    const start = createContestStarter({ games });
    const random = createRandom(3);
    const figures = Array.from({ length: figureCount }, (_, i) => i);
    return Array.from({ length: count }, () => {
      const contest = start({
        request: { kind: "MINIGAME", figures },
        contestants: figures.map((figure) => ({
          figure,
          playerId: ids[figure],
        })),
        random,
        now: 0,
      });
      expect(contest.hasTeams).toBe(kind !== "EVERYONE");
      expect(contest.view.figures.toSorted()).toEqual(figures);
      return contest.view.figures;
    });
  }

  test("without them, everybody keeps their place", () => {
    for (const figures of drawTeams("EVERYONE", 4, 5)) {
      expect(figures).toEqual([0, 1, 2, 3]);
    }
  });

  test.each([
    { figureCount: 4, size: 1 },
    { figureCount: 6, size: 2 },
  ])("everybody gets into the smaller one ($figureCount)", (options) => {
    const { figureCount, size } = options;
    expect(countSmallerTeam(figureCount)).toBe(size);
    const rounds = figureCount / size;
    const drawn = drawTeams("UNEVEN_TEAMS", figureCount, 5 * rounds);
    const firsts = new Set<number | undefined>();
    for (let from = 0; from < drawn.length; from += rounds) {
      const turn = drawn.slice(from, from + rounds);
      const smaller = turn.flatMap((figures) => figures.slice(0, size));
      expect(new Set(smaller).size).toBe(figureCount);
      firsts.add(smaller[0]);
    }
    // Nobody knows who begins.
    expect(firsts.size).toBeGreaterThan(1);
  });

  test("two against four, partners change", () => {
    const drawn = drawTeams("UNEVEN_TEAMS", 6, 15);
    const pairs = drawn.map((figures) => figures.slice(0, 2).toSorted().join());
    expect(new Set(pairs).size).toBeGreaterThan(11);
  });

  test.each([
    { figureCount: 4, rounds: 3 },
    { figureCount: 6, rounds: 10 },
  ])("in even ones, partners change ($figureCount)", (options) => {
    const { figureCount, rounds } = options;
    const together = new Map<string, number>();
    for (const figures of drawTeams("EVEN_TEAMS", figureCount, rounds)) {
      const half = figureCount / 2;
      for (const team of [figures.slice(0, half), figures.slice(half)]) {
        for (const one of team) {
          for (const other of team.filter((partner) => partner > one)) {
            const pair = `${one} ${other}`;
            together.set(pair, (together.get(pair) ?? 0) + 1);
          }
        }
      }
    }
    // Everybody was together with everybody, about equally often.
    expect(together.size).toBe((figureCount * (figureCount - 1)) / 2);
    const counts = [...together.values()];
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(2);
  });

  test.each([4, 6])(
    "whoever stopped at the pot is always among the few (%i)",
    (figureCount) => {
      const games = [createStaringContest("boss", "UNEVEN_TEAMS")];
      const start = createContestStarter({ games });
      const random = createRandom(5);
      const figures = Array.from({ length: figureCount }, (_, i) => i);
      const partners = new Set<number>();
      for (const leader of [2, 2, 3, 2, 2, 2]) {
        const { teams, view } = start({
          request: { kind: "STEW", figures, leader },
          contestants: figures.map((figure) => ({
            figure,
            playerId: undefined,
          })),
          random,
          now: 0,
        });
        const [few = [], many = []] = teams ?? [];
        expect(few).toHaveLength(countSmallerTeam(figureCount));
        expect(few).toContain(leader);
        expect([...few, ...many]).toEqual(view.figures);
        for (const partner of few) partners.add(partner);
      }
      // With six, it is somebody else every time.
      if (figureCount === 6) expect(partners.size).toBe(6);
    },
  );

  test("a player keeps the own pawn, wherever it stands", () => {
    const games = [createStaringContest("boss", "UNEVEN_TEAMS", [4])];
    const { contest, pass, passSteps } = startContest({ games, seed: 2 });
    const { figures } = contest.view;
    expect(figures).not.toEqual([0, 1, 2, 3]);
    pass(explanationMs + spareMs);
    passSteps(countdownSteps);
    const page = contest.room?.open("mia");
    const position = figures.indexOf(0);
    const step = (contest.room?.step ?? 0) + 1;
    const before = contest.room?.pawns[position]?.x ?? 0;
    page?.receive({ ...idle, x: 1, step, seenStep: step });
    passSteps(3);
    expect(contest.room?.pawns[position]?.x).toBeGreaterThan(before);
  });
});
