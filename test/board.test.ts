import { describe, expect, test } from "vitest";
import { Board, type Ranking } from "../src/server/board.ts";
import {
  countTurfs,
  decisionKinds,
  districtMap,
  pauseMs,
  rules,
  tempoNames,
  tempos,
  watchMs,
  waitMsOf,
  watchMsOf,
  type AwardKind,
  type BoardEvent,
  type BoardMap,
  type Choice,
  type DecisionKind,
  type GameRequest,
  type Tempo,
} from "../src/shared/board.ts";
import type { PadKind } from "../src/shared/map.ts";
import {
  createRandom,
  drawFrom,
  drawInteger,
  type Random,
} from "../src/shared/random.ts";

/** Until the next thing happens after an event, with the pause for everybody. */
const waits = Object.fromEntries(
  Object.entries(watchMs).map(([type, milliseconds]) => [
    type,
    milliseconds + (pauseMs[type as BoardEvent["type"]] ?? 0),
  ]),
) as Record<BoardEvent["type"], number>;

/** Pads in a circle. The areas alternate, so that a trap finds a target. */
function createMap(
  kinds: readonly PadKind[],
  forks: Record<number, readonly number[]> = {},
): BoardMap {
  return {
    pads: kinds.map((kind, pad) => ({
      x: pad,
      y: 0,
      z: 0,
      kind,
      area: pad % 2 ? "PORT" : "MARKET",
      next: (forks[pad] ?? [(pad + 1) % kinds.length]).map((to) => ({ to })),
    })),
    startPad: 0,
    homes: [],
    // The first one is no target for a trap on an odd pad.
    trapTargets: [5, 4],
  };
}

/** A board whose dice are known and whose clock only moves when told to. */
function startBoard({
  pads,
  forks,
  dice,
  tempo,
}: {
  pads: readonly PadKind[];
  forks?: Record<number, readonly number[]>;
  /**
   * One list per round with two dice, or twice the same one, by the number of
   * the figure. Traps draw from the same luck, so nothing follows after one.
   */
  dice: readonly (readonly (number | readonly [number, number])[])[];
  tempo?: Tempo;
}) {
  const faces = dice
    .flatMap((round, index) => {
      // The dice are rolled in the order of the turns.
      const first = index % round.length;
      return [...round.slice(first), ...round.slice(0, first)];
    })
    .flatMap((die) => [die, die].flat().slice(0, 2));
  const board = new Board({
    figureCount: dice[0]?.length ?? 0,
    rounds: 5,
    random: () => ((faces.shift() ?? 1) - 0.5) / 6,
    now: 0,
    map: createMap(pads, forks),
    ...(tempo && { tempo }),
  });
  const events: BoardEvent[] = [];
  let now = 0;

  function pass(milliseconds: number) {
    now += milliseconds;
    board.advance(now);
    events.push(...board.takeEvents());
  }

  /** Meanwhile, everyone takes the higher die, and nobody decides more. */
  function passUntil(isReached: () => boolean) {
    for (let tries = 0; tries < 2000; tries++) {
      if (isReached()) return;
      const { figure = 0, deciding } = board.viewFor(0).turn ?? {};
      const decision = board.decisionOf(figure);
      if (deciding === "DIE" && decision) {
        expect(board.decide(figure, "DIE", decision.fallback)).toBe(true);
      }
      pass(100);
    }
    throw new Error("This never happens");
  }

  const view = (figure = 0) => board.viewFor(figure);
  return {
    board,
    pass,
    view,
    cash: () => view().figures.map(({ cash }) => cash),
    positions: () => view().figures.map(({ pad }) => pad),
    /** Everything of these types since the last call. */
    seen: <Type extends BoardEvent["type"]>(...types: Type[]) =>
      events
        .splice(0)
        .filter((event): event is Extract<BoardEvent, { type: Type }> =>
          types.some((type) => type === event.type),
        ),
    untilAsked: (figure: number, kind: DecisionKind) =>
      passUntil(() => board.decisionOf(figure)?.kind === kind),
    /** On the way or at the end of it. Refuses everything before. */
    untilOffered: (figure: number, pad: number) =>
      passUntil(() => {
        const decision = board.decisionOf(figure);
        return decision?.kind === "TURF" && decision.options.includes(pad);
      }),
    untilPhase: (phase: string) => passUntil(() => view().phase === phase),
    untilGame: (kind: string) =>
      passUntil(() => board.requestedGame?.kind === kind),
    playMinigame: (ranking: Ranking) => {
      passUntil(() => board.requestedGame?.kind === "MINIGAME");
      expect(board.finishGame(ranking)).toBe(true);
    },
  };
}

const fill = (count: number, kind: PadKind = "CASH") =>
  Array.from({ length: count }, () => kind);

/** Until then, everybody only watches how somebody rolls. */
const rollingMs = waits.TURN_STARTED + waits.ROLLED;
/** So long somebody has to decide in the first round. */
const firstLimitMs = tempos.BRISK.firstDecisionLimitMs;

describe("rolling", () => {
  const dice = [
    [
      [2, 5],
      [6, 1],
      [4, 4],
    ],
  ] as const;

  test("everyone starts at the same pad with 10 cash, and waits for their turn", () => {
    const { view, pass } = startBoard({ pads: fill(6), dice });
    const before = {
      you: 1,
      round: 1,
      rounds: 5,
      tempo: "BRISK",
      phase: "ROLL",
      order: [0, 1, 2],
      turn: { figure: 0, stepsLeft: 0 },
      figures: [
        { pad: 0, cash: 10 },
        { pad: 0, cash: 10 },
        { pad: 0, cash: 10 },
      ],
      turfs: [],
    };
    expect(view(1)).toEqual(before);
    pass(waits.TURN_STARTED);
    expect(view(1).turn).toEqual({ figure: 0, stepsLeft: 0, dice: [2, 5] });
    pass(waits.ROLLED);
    const turn = { figure: 0, stepsLeft: 0, dice: [2, 5], deciding: "DIE" };
    const decision = {
      kind: "DIE",
      options: [2, 5],
      fallback: 5,
      remainingMs: firstLimitMs,
    };
    // Everybody else sees the same offer, and whose it is.
    expect(view(1)).toEqual({
      ...before,
      turn,
      othersDecision: { ...decision, figure: 0 },
    });
    expect(view(0)).toEqual({ ...before, you: 0, turn, decision });
  });

  test("only whoever has the turn may pick, and everybody sees what", () => {
    const { board, pass, view, seen } = startBoard({ pads: fill(6), dice });
    expect(board.decide(0, "DIE", 2)).toBe(false);
    pass(rollingMs);
    expect(board.decide(1, "DIE", 6)).toBe(false);
    expect(board.decide(1, "DIE", 5)).toBe(false);
    expect(board.decide(0, "DIE", 2)).toBe(true);
    expect(board.decide(0, "DIE", 5)).toBe(false);
    for (const viewer of [0, 1, 2]) {
      expect(view(viewer)).toMatchObject({
        phase: "WALK",
        turn: { figure: 0, dice: [2, 5], picked: 2, stepsLeft: 2 },
      });
    }
    pass(0);
    expect(seen("TURN_STARTED", "ROLLED", "PICKED")).toEqual([
      { type: "TURN_STARTED", figure: 0 },
      { type: "ROLLED", figure: 0, dice: [2, 5] },
      { type: "PICKED", figure: 0, die: 2 },
    ]);
  });

  test("the higher die is picked once the time is up", () => {
    const { pass, view } = startBoard({ pads: fill(6), dice });
    pass(rollingMs + firstLimitMs - 1);
    expect(view()).toMatchObject({
      phase: "ROLL",
      decision: { remainingMs: 1 },
    });
    pass(1);
    expect(view()).toMatchObject({ phase: "WALK", turn: { picked: 5 } });
  });
});

describe("the tempo", () => {
  const dice = [[5, 2]];
  const startAt = (tempo: Tempo) =>
    startBoard({ pads: ["CASH", "CASH", "KIOSK", ...fill(3)], dice, tempo });

  test("gives more time to decide, most of all in the first round", () => {
    const limits = tempoNames.map((tempo) => {
      const { untilAsked, view, playMinigame } = startAt(tempo);
      untilAsked(0, "DIE");
      const first = view().decision?.remainingMs ?? 0;
      playMinigame([[0], [1]]);
      untilAsked(1, "DIE");
      const later = view(1).decision?.remainingMs ?? 0;
      expect(first).toBeGreaterThan(later);
      return later;
    });
    // Time only passes in tenths of a second.
    expect(Math.min(...limits)).toBeGreaterThan(20_000 - 100);
    expect(limits).toEqual(limits.toSorted((a, b) => b - a));
  });

  test("makes everything wait longer that somebody has to read", () => {
    for (const type of Object.keys(watchMs) as BoardEvent["type"][]) {
      const [easy = 0, normal = 0, brisk = 0] = tempoNames.map((tempo) =>
        waitMsOf({ type } as BoardEvent, tempo),
      );
      expect(easy).toBeGreaterThanOrEqual(normal);
      expect(normal).toBeGreaterThanOrEqual(brisk);
      expect(brisk).toBe(watchMs[type] + (pauseMs[type] ?? 0));
    }
  });

  test("shows an answer before anything comes of it, also if it is no", () => {
    const { board, untilAsked, pass, seen, view, cash } = startAt("EASY");
    untilAsked(0, "DIE");
    expect(view(1).othersDecision).toMatchObject({ figure: 0, kind: "DIE" });
    expect(view(0).othersDecision).toBeUndefined();
    board.decide(0, "DIE", 5);
    untilAsked(0, "KIOSK");
    const options = view(0).decision?.options;
    expect(view(1).othersDecision?.options).toEqual(options);
    board.decide(0, "KIOSK", "PASS");
    const answer = { type: "DECIDED", figure: 0, kind: "KIOSK" } as const;
    pass(0);
    expect(seen("DECIDED")).toEqual([{ ...answer, choice: "PASS" }]);
    expect(view(1).othersDecision).toBeUndefined();
    expect(cash()[0]).toBe(rules.startCash);
    expect(view().figures[0]?.pad).toBe(2);
    pass(waitMsOf({ ...answer, choice: "PASS" }, "EASY"));
    expect(view().figures[0]?.pad).toBe(3);
  });
});

describe("turns", () => {
  test("whoever was drawn begins the first round, and then it goes around", () => {
    const board = new Board({
      figureCount: 3,
      rounds: 5,
      random: createRandom(1),
      now: 0,
      starter: 2,
    });
    expect(board.viewFor(0).order).toEqual([2, 0, 1]);
  });

  test("whoever begins in one round comes last in the next one", () => {
    const { untilPhase, untilAsked, playMinigame, seen, view } = startBoard({
      pads: fill(6),
      dice: Array.from({ length: 5 }, () => [1, 2, 3]),
    });
    for (const order of [
      [0, 1, 2],
      [1, 2, 0],
      [2, 0, 1],
      [0, 1, 2],
      [1, 2, 0],
    ]) {
      expect(view().order).toEqual(order);
      for (const figure of order) {
        untilAsked(figure, "DIE");
        expect(view().turn?.figure).toBe(figure);
      }
      untilPhase("MINIGAME");
      expect(view().turn).toBeUndefined();
      expect(view().order).toEqual(order);
      expect(seen("TURN_STARTED").map(({ figure }) => figure)).toEqual(order);
      playMinigame([[0, 1, 2]]);
      expect(view().turn).toBeUndefined();
      untilPhase(view().round < 5 ? "ROLL" : "FINISHED");
    }
  });

  test("the next one only begins when everything is over", () => {
    const { untilPhase, seen } = startBoard({
      pads: ["CASH", "TURF", "SWAP", "CASH", "CASH", "CASH"],
      dice: [[1, 2, 3]],
    });
    untilPhase("MINIGAME");
    const types = [
      "TURN_STARTED",
      "ROLLED",
      "PICKED",
      "STEPPED",
      "CASH_FOUND",
      "PASSED",
    ] as const;
    expect(seen(...types).map(({ type, figure }) => [figure, type])).toEqual([
      ...["TURN_STARTED", "ROLLED", "PICKED"].map((type) => [0, type]),
      [0, "STEPPED"],
      [0, "PASSED"],
      ...["TURN_STARTED", "ROLLED", "PICKED"].map((type) => [1, type]),
      ...fill(2).map(() => [1, "STEPPED"]),
      [1, "PASSED"],
      ...["TURN_STARTED", "ROLLED", "PICKED"].map((type) => [2, type]),
      ...fill(3).map(() => [2, "STEPPED"]),
      [2, "CASH_FOUND"],
    ]);
  });

  test("begin where somebody was swapped to before", () => {
    const { board, untilAsked, untilPhase, positions, seen } = startBoard({
      pads: ["CASH", "SWAP", ...fill(4)],
      dice: [[1, 2, 3]],
    });
    untilAsked(0, "SWAP");
    board.decide(0, "SWAP", 1);
    expect(positions()).toEqual([0, 1, 0]);
    untilPhase("MINIGAME");
    expect(positions()).toEqual([0, 3, 3]);
    const steps = seen("STEPPED").filter(({ figure }) => figure === 1);
    expect(steps.map(({ from, to }) => [from, to])).toEqual([
      [1, 2],
      [2, 3],
    ]);
  });

  test("begin where a trap has carried somebody before", () => {
    const { untilAsked, untilPhase, playMinigame, positions, seen } =
      startBoard({
        pads: ["CASH", "TRAP", ...fill(4)],
        dice: [[2, 1]],
      });
    untilPhase("MINIGAME");
    expect(positions()).toEqual([2, 4]);
    playMinigame([[0, 1]]);
    // Now it is the first one.
    untilAsked(1, "DIE");
    seen();
    untilAsked(0, "DIE");
    expect(seen("STEPPED")).toEqual([
      { type: "STEPPED", figure: 1, from: 4, to: 5 },
    ]);
  });

  test("go on after a duel in the middle of the round", () => {
    const { board, untilAsked, untilGame, pass, view, seen } = startBoard({
      pads: ["CASH", "DUEL", ...fill(4)],
      dice: [[1, 2, 3]],
    });
    untilAsked(0, "DUEL");
    board.decide(0, "DUEL", 2);
    untilGame("DUEL");
    const turn = { figure: 0, stepsLeft: 0 };
    pass(60_000);
    // The one who was challenged neither loses nor gets a turn by that.
    expect(view()).toMatchObject({ phase: "PAD", round: 1, turn });
    expect(board.finishGame([[2], [0]])).toBe(true);
    expect(view().turn?.figure).toBe(0);
    untilGame("MINIGAME");
    expect(seen("TURN_STARTED").map(({ figure }) => figure)).toEqual([0, 1, 2]);
    expect(view().round).toBe(1);
  });
});

describe("walking", () => {
  test("goes pad by pad, while everybody else stands still", () => {
    const { board, pass, positions, view } = startBoard({
      pads: fill(6),
      dice: [[3, 1]],
    });
    pass(rollingMs);
    board.decide(0, "DIE", 3);
    pass(waits.PICKED - 1);
    expect(positions()).toEqual([0, 0]);
    pass(1);
    expect(positions()).toEqual([1, 0]);
    expect(view().turn?.stepsLeft).toBe(2);
    pass(waits.STEPPED);
    expect(positions()).toEqual([2, 0]);
    pass(waits.STEPPED);
    expect(positions()).toEqual([3, 0]);
    expect(view()).toMatchObject({ phase: "WALK", turn: { stepsLeft: 0 } });
    pass(waits.STEPPED);
    expect(view().phase).toBe("PAD");
    pass(rules.arrivalMs + waits.CASH_FOUND);
    expect(view()).toMatchObject({ phase: "ROLL", turn: { figure: 1 } });
    expect(positions()).toEqual([3, 0]);
  });

  test("a figure chooses at every fork, but not at one where it stops", () => {
    const { board, untilAsked, pass, positions, view, ...game } = startBoard({
      pads: fill(8),
      forks: { 1: [2, 4], 5: [6, 0] },
      dice: [[5, 1]],
    });
    untilAsked(0, "WAY");
    expect(positions()).toEqual([1, 0]);
    expect(view(1).turn?.deciding).toBe("WAY");
    expect(view(1).decision).toBeUndefined();
    expect(board.decisionOf(0)).toEqual({
      kind: "WAY",
      options: [2, 4],
      fallback: 2,
    });
    expect(board.decide(1, "WAY", 4)).toBe(false);
    expect(board.decide(0, "WAY", 4)).toBe(true);
    expect(positions()).toEqual([4, 0]);
    pass(2 * watchMs.STEPPED);
    expect(positions()).toEqual([5, 0]);
    // An answer to the first fork is too late for the second one.
    expect(board.decide(0, "WAY", 4)).toBe(false);
    expect(board.decide(0, "WAY", 0)).toBe(true);
    pass(waits.STEPPED);
    expect(positions()).toEqual([1, 0]);
    game.untilPhase("MINIGAME");
    expect(positions()).toEqual([1, 1]);
    expect(game.seen("STEPPED")).toHaveLength(6);
  });

  test("once the time is up at a fork, the first way is taken", () => {
    const { untilAsked, pass, positions, view } = startBoard({
      pads: fill(6),
      forks: { 0: [3, 1] },
      dice: [[1, 1]],
    });
    untilAsked(0, "WAY");
    pass((view().decision?.remainingMs ?? 0) - 1);
    expect(positions()).toEqual([0, 0]);
    expect(view().decision?.remainingMs).toBe(1);
    pass(1);
    expect(positions()).toEqual([3, 0]);
  });
});

describe("a turf", () => {
  const pads: PadKind[] = ["CASH", "TURF", ...fill(4)];

  test("is claimed for 8 cash, and not without an answer", () => {
    const { board, untilAsked, pass, cash, seen, view } = startBoard({
      pads,
      dice: [[1, 1]],
    });
    untilAsked(0, "TURF");
    expect(board.decisionOf(0)).toEqual({
      kind: "TURF",
      options: [1, "PASS"],
      fallback: "PASS",
      price: 8,
    });
    pass(10_000);
    expect(view().turfs).toEqual([]);

    untilAsked(1, "TURF");
    expect(board.decide(1, "TURF", 1)).toBe(true);
    expect(view().turfs).toEqual([{ pad: 1, owner: 1, takeoverPrice: 12 }]);
    expect(cash()).toEqual([10, 2]);
    pass(0);
    expect(seen("TURF_CLAIMED", "TURF_TAKEN_OVER", "PASSED")).toEqual([
      { type: "PASSED", figure: 0, kind: "TURF" },
      { type: "TURF_CLAIMED", figure: 1, pad: 1, price: 8 },
    ]);
  });

  test("costs 4 more with every takeover, and nothing goes to the owner", () => {
    const game = startBoard({
      pads,
      dice: [
        [1, 1],
        [6, 6],
        [6, 6],
      ],
    });
    const { board, untilAsked, untilPhase, playMinigame, cash, seen } = game;
    untilAsked(0, "TURF");
    board.decide(0, "TURF", 1);
    // Figure 1 has to pay the toll right away. The other 10 cash are more than
    // it has left, so it is not even asked.
    untilPhase("MINIGAME");
    expect(cash()).toEqual([10 - 8 + 2, 10 - 2]);
    playMinigame([[0], [1]]);
    expect(cash()).toEqual([4 + 8, 8 + 5]);

    // Now Figure 1 comes first. The toll it has just paid is a part of the 12.
    untilAsked(1, "TURF");
    expect(board.decisionOf(1)).toMatchObject({ price: 10, credit: 2 });
    board.decide(1, "TURF", 1);
    expect(cash()).toEqual([12 + 2, 13 - 12]);
    // Then Figure 0 pays on what was its own turf, and cannot afford 16 cash.
    playMinigame([[0], [1]]);
    expect(cash()).toEqual([14 - 2 + 8, 1 + 2 + 5]);

    untilAsked(0, "TURF");
    expect(board.decisionOf(0)).toMatchObject({ price: 14, credit: 2 });
    board.decide(0, "TURF", 1);
    expect(game.view().turfs).toEqual([
      { pad: 1, owner: 0, takeoverPrice: 20 },
    ]);
    expect(cash()).toEqual([20 - 16, 8 + 2]);
    game.pass(0);
    expect(seen("TURF_CLAIMED", "TURF_TAKEN_OVER")).toEqual([
      { type: "TURF_CLAIMED", figure: 0, pad: 1, price: 8 },
      {
        type: "TURF_TAKEN_OVER",
        figure: 1,
        previousOwner: 0,
        pad: 1,
        price: 10,
      },
      {
        type: "TURF_TAKEN_OVER",
        figure: 0,
        previousOwner: 1,
        pad: 1,
        price: 14,
      },
    ]);
  });

  test("is only offered to those who can pay the whole price", () => {
    const poor = startBoard({
      pads: ["CASH", "DUEL", "TURF", ...fill(3)],
      dice: [[1, 2]],
    });
    poor.untilAsked(0, "DUEL");
    poor.board.decide(0, "DUEL", 1);
    poor.board.finishGame([[0], [1]]);
    expect(poor.cash()).toEqual([15, 5]);
    poor.untilPhase("MINIGAME");
    // It stood there, but nobody asked, so it did not refuse either.
    expect(poor.positions()).toEqual([1, 2]);
    expect(poor.seen("PASSED", "TURF_TOO_EXPENSIVE")).toEqual([
      { type: "TURF_TOO_EXPENSIVE", figure: 1, pad: 2, price: 8 },
    ]);

    const exact = startBoard({
      pads: ["CASH", "TURF", "TURF", ...fill(3)],
      dice: [[1, 2]],
    });
    exact.untilAsked(0, "TURF");
    exact.board.decide(0, "TURF", 1);
    exact.untilAsked(1, "TURF");
    expect(exact.cash()).toEqual([4, 8]);
    expect(exact.board.decide(1, "TURF", 2)).toBe(true);
    expect(exact.cash()).toEqual([4, 0]);
  });

  test("costs its owner nothing once there is no tower left to build", () => {
    const { board, untilAsked, untilPhase, playMinigame, cash, seen, view } =
      startBoard({
        pads,
        dice: [
          [1, 2],
          [6, 1],
        ],
      });
    untilAsked(0, "TURF");
    board.decide(0, "TURF", 1);
    playMinigame([[1], [0]]);
    untilPhase("ROLL");
    // Not enough for a watchtower.
    expect(cash()[0]).toBe(10 - 8 + 2 + 5);
    seen();
    playMinigame([[0], [1]]);
    expect(seen("TOLL_PAID", "PASSED", "OWN_TURF_VISITED")).toEqual([
      { type: "OWN_TURF_VISITED", figure: 0, pad: 1 },
    ]);
    expect(view().figures[0]?.pad).toBe(1);
    expect(cash()[0]).toBe(9 + 8);
  });

  test("nobody pays more toll than they have", () => {
    const game = startBoard({
      pads: ["CASH", ...fill(4, "TURF"), "CASH"],
      dice: [
        [4, 3, 2, 1],
        [1, 2, 4, 3],
      ],
    });
    const { board, untilAsked, untilOffered, playMinigame, cash, seen } = game;
    // The first one walks furthest, so nobody has to pay yet.
    for (const [figure, pad] of [4, 3, 2, 1].entries()) {
      untilOffered(figure, pad);
      board.decide(figure, "TURF", pad);
    }
    playMinigame([[0], [1], [2], [3]]);
    expect(cash()).toEqual([10, 6, 4, 3]);

    // Figure 3 passes two foreign turfs and stops on the third one.
    untilAsked(3, "DIE");
    const before = cash();
    seen();
    untilAsked(0, "DIE");
    expect(seen("TOLL_PAID")).toEqual([
      { type: "TOLL_PAID", figure: 3, owner: 2, pad: 2, amount: 2 },
      { type: "TOLL_PAID", figure: 3, owner: 1, pad: 3, amount: 1 },
      { type: "TOLL_PAID", figure: 3, owner: 0, pad: 4, amount: 0 },
    ]);
    const paid = [0, 1, 2, -3];
    expect(cash()).toEqual(
      before.map((amount, figure) => amount + (paid[figure] ?? 0)),
    );
    expect(cash()[3]).toBe(0);
  });
});

describe("a turf on the way", () => {
  const pads: PadKind[] = ["CASH", "TURF", "CASH", "CASH", "TURF", "CASH"];

  test("is for sale, and then the walk goes on at once", () => {
    const game = startBoard({ pads, dice: [[3, 3]] });
    const { board, untilAsked, untilPhase, view, pass } = game;
    untilAsked(0, "TURF");
    expect(view()).toMatchObject({ phase: "WALK", turn: { stepsLeft: 2 } });
    expect(game.positions()).toEqual([1, 0]);
    board.decide(0, "TURF", 1);
    expect(game.cash()).toEqual([2, 10]);
    const claim = {
      type: "TURF_CLAIMED",
      figure: 0,
      pad: 1,
      price: 8,
    } as const;
    pass(0);
    expect(game.seen("TURF_CLAIMED")).toEqual([{ ...claim, isPassing: true }]);
    // Everybody else has to wait less than for a stop.
    const passing = { ...claim, isPassing: true } as const;
    expect(watchMsOf(passing)).toBeLessThan(watchMsOf(claim) / 2);
    pass(waitMsOf(passing));
    expect(game.positions()).toEqual([2, 0]);
    untilPhase("PAD");
    expect(game.positions()).toEqual([3, 0]);
  });

  test("nobody hears about it who refuses, cannot pay or meets a tower", () => {
    const game = startBoard({ pads, dice: [[3, 3]] });
    const { board, untilAsked, untilPhase, seen, pass } = game;
    untilAsked(0, "TURF");
    board.decide(0, "TURF", "PASS");
    expect(game.positions()).toEqual([2, 0]);
    untilAsked(1, "TURF");
    // Whoever says nothing goes on as well.
    pass(firstLimitMs);
    expect(game.positions()).toEqual([3, 2]);
    untilPhase("MINIGAME");
    expect(seen("PASSED", "TURF_TOO_EXPENSIVE")).toEqual([]);
  });

  test("can be taken over, and the toll counts towards the price", () => {
    const game = startBoard({
      pads,
      dice: [
        [3, 5],
        [6, 2],
      ],
    });
    const { board, untilAsked, playMinigame, cash, seen, view } = game;
    untilAsked(0, "TURF");
    board.decide(0, "TURF", 1);
    playMinigame([[1], [0]]);
    // Round two begins with figure 1 on pad 5, which walks past the start.
    const before = cash();
    untilAsked(1, "TURF");
    expect(board.decisionOf(1)).toEqual({
      kind: "TURF",
      options: [1, "PASS"],
      fallback: "PASS",
      price: 10,
      credit: 2,
    });
    board.decide(1, "TURF", 1);
    expect(cash()).toEqual([before[0]! + 2, before[1]! - 12]);
    expect(view().turfs).toEqual([{ pad: 1, owner: 1, takeoverPrice: 16 }]);
    game.pass(0);
    expect(seen("TURF_TAKEN_OVER")).toMatchObject([
      { figure: 1, previousOwner: 0, price: 10 },
    ]);
  });
});

describe("a watchtower", () => {
  const pads: PadKind[] = ["CASH", "TURF", ...fill(4)];

  /** Figure 0 has a turf and stands on it again, with this much cash. */
  function ownTurf() {
    const game = startBoard({
      pads,
      dice: [
        [1, 2],
        [6, 6],
        [6, 6],
        [6, 6],
      ],
    });
    game.untilAsked(0, "TURF");
    game.board.decide(0, "TURF", 1);
    game.playMinigame([[0], [1]]);
    return game;
  }

  test("costs its owner 10, once, and counts and takes twice as much", () => {
    const { board, untilAsked, playMinigame, cash, seen, view, ...game } =
      ownTurf();
    untilAsked(0, "EXTEND");
    expect(board.decisionOf(0)).toEqual({
      kind: "EXTEND",
      options: [1, "PASS"],
      fallback: "PASS",
      price: 10,
    });
    const [before = 0] = cash();
    seen();
    board.decide(0, "EXTEND", 1);
    expect(cash()[0]).toBe(before - 10);
    expect(view().turfs).toEqual([
      // 8 and 10 that figure 0 has paid, and the 4 on top.
      { pad: 1, owner: 0, takeoverPrice: 22, isExtended: true },
    ]);
    expect(countTurfs(view().turfs, 0)).toBe(2);
    expect(countTurfs(view().turfs, 1)).toBe(0);
    playMinigame([[0], [1]]);
    expect(seen("TURF_EXTENDED", "OWN_TURF_VISITED")).toEqual([
      { type: "TURF_EXTENDED", figure: 0, pad: 1, price: 10 },
    ]);
    playMinigame([[0], [1]]);
    // Figure 0 has nothing left to build, and figure 1 walks past it.
    expect(seen("TOLL_PAID", "OWN_TURF_VISITED")).toEqual([
      { type: "OWN_TURF_VISITED", figure: 0, pad: 1 },
      { type: "TOLL_PAID", figure: 1, owner: 0, pad: 1, amount: 4 },
    ]);
    expect(game.positions()[0]).toBe(1);
  });

  test("can be bought together with a turf", () => {
    const { board, untilAsked, playMinigame, cash, seen, view, pass } =
      startBoard({
        pads: ["CASH", "CASH", "TURF", ...fill(3)],
        dice: [
          [1, 1],
          [1, 1],
        ],
      });
    playMinigame([[0], [1]]);
    untilAsked(0, "TURF");
    expect(board.decisionOf(0)?.options).toEqual([2, "WITH_TOWER", "PASS"]);
    const [before = 0] = cash();
    seen();
    expect(board.decide(0, "TURF", "WITH_TOWER")).toBe(true);
    pass(waits.TURF_CLAIMED);
    expect(cash()[0]).toBe(before - 18);
    expect(view().turfs).toEqual([
      { pad: 2, owner: 0, takeoverPrice: 22, isExtended: true },
    ]);
    expect(seen("TURF_CLAIMED", "TURF_EXTENDED")).toEqual([
      { type: "TURF_CLAIMED", figure: 0, pad: 2, price: 8 },
      { type: "TURF_EXTENDED", figure: 0, pad: 2, price: 10 },
    ]);
  });
});

describe("the other pads", () => {
  test("a cash pad brings 3 cash, in an order that rotates", () => {
    const { playMinigame, cash, seen } = startBoard({
      pads: fill(6),
      dice: [
        [1, 2, 3],
        [1, 1, 1],
      ],
    });
    playMinigame([[0, 1, 2]]);
    expect(cash()).toEqual([21, 21, 21]);
    expect(seen("CASH_FOUND")).toEqual([
      { type: "CASH_FOUND", figure: 0, pad: 1, amount: 3 },
      { type: "CASH_FOUND", figure: 1, pad: 2, amount: 3 },
      { type: "CASH_FOUND", figure: 2, pad: 3, amount: 3 },
    ]);
    playMinigame([[0, 1, 2]]);
    expect(seen("CASH_FOUND").map(({ figure }) => figure)).toEqual([1, 2, 0]);
  });

  test("a swap triggers nothing for either of them", () => {
    const { board, untilAsked, ...game } = startBoard({
      pads: ["CASH", "TRAP", "SWAP", ...fill(3)],
      dice: [
        [2, 3, 3],
        [3, 1, 1],
      ],
    });
    untilAsked(0, "SWAP");
    expect(board.decisionOf(0)?.options).toEqual([1, 2, "PASS"]);
    expect(board.decide(0, "SWAP", 0)).toBe(false);
    expect(board.decide(0, "SWAP", 1)).toBe(true);
    expect(game.positions()).toEqual([0, 2, 0]);
    // Figure 1 stands on the pad to swap now, but did not walk there.
    game.pass(waits.SWAPPED);
    expect(game.view()).toMatchObject({ phase: "ROLL", turn: { figure: 1 } });
    expect(game.cash()).toEqual([10, 10, 10]);
    expect(game.seen("SWAPPED", "CASH_FOUND", "TRAPPED")).toEqual([
      { type: "SWAPPED", figure: 0, other: 1, from: 2, to: 0 },
    ]);
  });

  test("a swap onto a foreign turf costs no toll", () => {
    const { board, untilAsked, ...game } = startBoard({
      pads: ["CASH", "TURF", "SWAP", ...fill(3)],
      dice: [[1, 2]],
    });
    untilAsked(0, "TURF");
    board.decide(0, "TURF", 1);
    untilAsked(1, "SWAP");
    // It has paid on its way there.
    expect(game.cash()).toEqual([4, 8]);
    board.decide(1, "SWAP", 0);
    game.untilPhase("MINIGAME");
    expect(game.positions()).toEqual([2, 1]);
    expect(game.cash()).toEqual([4, 8]);
  });

  test("no answer means no swap and no duel", () => {
    const { untilPhase, positions, seen } = startBoard({
      pads: ["CASH", "SWAP", "DUEL", ...fill(3)],
      dice: [[1, 2]],
    });
    untilPhase("MINIGAME");
    expect(positions()).toEqual([1, 2]);
    expect(seen("SWAPPED", "DUEL_STARTED", "PASSED")).toEqual([
      { type: "PASSED", figure: 0, kind: "SWAP" },
      { type: "PASSED", figure: 1, kind: "DUEL" },
    ]);
  });

  test("a duel asks for a winner and moves up to 3 cash", () => {
    const { board, untilAsked, ...game } = startBoard({
      pads: ["CASH", "DUEL", "TURF", ...fill(3)],
      dice: [
        [2, 1],
        [6, 5],
      ],
    });
    untilAsked(0, "TURF");
    board.decide(0, "TURF", 2);
    untilAsked(1, "DUEL");
    expect(board.decide(1, "DUEL", 0)).toBe(true);
    const request = { kind: "DUEL", figures: [1, 0] };
    expect(board.requestedGame).toEqual(request);
    expect(game.view().game).toEqual(request);
    // The board waits as long as the duel takes.
    game.pass(60_000);
    expect(game.view().phase).toBe("PAD");
    expect(board.finishGame([[1]])).toBe(false);
    expect(board.finishGame([[1], [0]])).toBe(true);
    // Figure 0 only had 2 cash left after claiming the turf.
    expect(game.cash()).toEqual([0, 12]);
    game.untilPhase("MINIGAME");
    expect(game.seen("DUEL_STARTED", "DUEL_WON")).toEqual([
      { type: "DUEL_STARTED", challenger: 1, opponent: 0 },
      { type: "DUEL_WON", winner: 1, loser: 0, amount: 2 },
    ]);
  });

  test("the challenger can lose a duel, and a draw costs nothing", () => {
    for (const { ranking, expected } of [
      { ranking: [[1], [0]], expected: [5, 18] },
      { ranking: [[0, 1]], expected: [10, 13] },
    ]) {
      const { board, untilAsked, ...game } = startBoard({
        pads: ["CASH", "DUEL", ...fill(4)],
        dice: [[1, 2]],
      });
      untilAsked(0, "DUEL");
      board.decide(0, "DUEL", 1);
      expect(board.finishGame(ranking)).toBe(true);
      game.untilPhase("MINIGAME");
      expect(game.cash()).toEqual(expected);
    }
  });

  test("a trap carries the figure into another area without an effect", () => {
    const { untilPhase, positions, cash, seen } = startBoard({
      pads: ["CASH", "TRAP", ...fill(4)],
      dice: [[1, 1]],
    });
    untilPhase("MINIGAME");
    expect(seen("TRAPPED")).toEqual([
      { type: "TRAPPED", figure: 0, from: 1, to: 4 },
      { type: "TRAPPED", figure: 1, from: 1, to: 4 },
    ]);
    expect(positions()).toEqual([4, 4]);
    expect(cash()).toEqual([10, 10]);
  });

  test("every trap of the district has targets in other areas", () => {
    const { pads, trapTargets } = districtMap;
    const areas = trapTargets.map((target) => pads[target]?.area);
    expect(areas).not.toContain(undefined);
    for (const pad of pads.filter(({ kind }) => kind === "TRAP")) {
      expect(areas.some((area) => area !== pad.area)).toBe(true);
    }
    // Nothing happens to whoever lands there, so nothing may look like it.
    for (const target of trapTargets) {
      expect(pads[target]).toMatchObject({ kind: "CASH" });
      expect(pads[target]?.next).toHaveLength(1);
    }
  });
});

describe("the minigame", () => {
  test.each([
    { ranking: [[2], [0], [3], [1]], payouts: [4, 1, 8, 2] },
    { ranking: [[2, 0], [3], [1]], payouts: [8, 1, 8, 2] },
    { ranking: [[1], [0, 2, 3]], payouts: [4, 8, 4, 4] },
    { ranking: [[0, 1, 2, 3]], payouts: [8, 8, 8, 8] },
    { ranking: [[1], [0]], payouts: [5, 8] },
    { ranking: [[1], [0], [2]], payouts: [4, 8, 2] },
    { ranking: [[4], [3], [2], [1], [0]], payouts: [1, 2, 3, 5, 8] },
    { ranking: [[5], [0], [4], [1], [3], [2]], payouts: [5, 2, 0, 1, 3, 8] },
    { ranking: [[5], [0, 4], [1, 2, 3]], payouts: [5, 2, 2, 2, 5, 8] },
  ])("$ranking pays $payouts", ({ ranking, payouts }) => {
    const { playMinigame, cash, view, pass } = startBoard({
      pads: fill(6),
      dice: [payouts.map(() => 1)],
    });
    playMinigame(ranking);
    expect(cash()).toEqual(payouts.map((amount) => 13 + amount));
    // There is a moment to enjoy it.
    pass(waits.PAID_OUT - 1);
    expect(view()).toMatchObject({ round: 1, phase: "MINIGAME" });
    pass(1);
    expect(view()).toMatchObject({ round: 2, phase: "ROLL" });
  });

  test.each([
    { ranking: [[2], [0, 1, 3]], cash: [1, 1, 5, 1] },
    { ranking: [[0, 1, 3], [2]], cash: [5, 5, 1, 5] },
    {
      ranking: [
        [0, 3],
        [1, 2],
      ],
      cash: [5, 1, 1, 5],
    },
    {
      ranking: [
        [1, 4],
        [0, 2, 3, 5],
      ],
      cash: [1, 5, 1, 1, 5, 1],
    },
    {
      ranking: [
        [0, 2, 3, 5],
        [1, 4],
      ],
      cash: [5, 1, 5, 5, 1, 5],
    },
    {
      ranking: [
        [0, 1, 2],
        [3, 4, 5],
      ],
      cash: [5, 5, 5, 1, 1, 1],
    },
    // Nobody won, so both sides share what there is.
    { ranking: [[0, 1, 2, 3]], cash: [3, 3, 3, 3] },
  ])("the teams $ranking get $cash", ({ ranking, cash: payouts }) => {
    const { board, untilGame, cash, seen, pass } = startBoard({
      pads: ["CASH", "STEW", ...fill(4)],
      dice: [payouts.map(() => 1)],
    });
    untilGame("STEW");
    expect(board.finishGame(ranking, true)).toBe(true);
    pass(1);
    expect(cash()).toEqual(payouts.map((amount) => 10 + amount));
    // The larger team is second, and not fourth or fifth.
    const placements = seen("PAID_OUT").map(({ placement }) => placement);
    expect(Math.max(...placements)).toBe(ranking.length);
  });

  test("only a complete ranking counts, and only when it is asked for", () => {
    const { board, untilGame, view } = startBoard({
      pads: fill(6),
      dice: [[1, 1, 1]],
    });
    expect(board.finishGame([[0], [1], [2]])).toBe(false);
    untilGame("MINIGAME");
    const before = view();
    for (const ranking of [
      [],
      [[0], [1]],
      [[0], [1], [1]],
      [[0], [1], [3]],
      [[0], [1], [2], [2]],
    ]) {
      expect(board.finishGame(ranking)).toBe(false);
    }
    expect(view()).toEqual(before);
    expect(board.finishGame([[0], [1], [2]])).toBe(true);
    expect(board.finishGame([[0], [1], [2]])).toBe(false);
  });
});

test("a stew pays less than the game at the end of the round", () => {
  const { payouts, teamPayouts } = rules;
  const { winner, loser } = teamPayouts;
  expect(winner).toBeGreaterThan(loser);
  // What a figure gets on average if both sides win equally often.
  const perFigure = (winner + loser) / 2;
  for (const amounts of payouts.filter(({ length }) => length % 2 === 0)) {
    const sum = amounts.reduce((total: number, amount) => total + amount, 0);
    expect(perFigure).toBeLessThan(sum / amounts.length);
  }
});

describe("the stew", () => {
  const start = () =>
    startBoard({
      pads: ["CASH", "STEW", "STEW", "CASH", ...fill(2)],
      dice: [
        [1, 2, 3, 3],
        [3, 6, 4, 4],
      ],
    });

  test("gets everybody into a game with teams, in the middle of a turn", () => {
    const { board, untilGame, view, seen, cash, pass } = start();
    untilGame("STEW");
    expect(board.requestedGame).toEqual({
      kind: "STEW",
      figures: [0, 1, 2, 3],
      leader: 0,
    });
    expect(view()).toMatchObject({ isStewEaten: true, turn: { figure: 0 } });
    board.announceTeams([[1, 2, 3], [0]]);
    pass(1);
    expect(seen("STEW_STARTED", "TEAMS_DRAWN")).toEqual([
      { type: "STEW_STARTED", figure: 0 },
      // The team of whoever is to blame comes first.
      { type: "TEAMS_DRAWN", figure: 0, teams: [[0], [1, 2, 3]] },
    ]);
    const before = cash();
    expect(board.finishGame([[0], [1, 2, 3]], true)).toBe(true);
    const { winner, loser } = rules.teamPayouts;
    expect(cash()).toEqual(
      before.map((amount, figure) => amount + (figure ? loser : winner)),
    );
    // Then it is the next one's turn, as if nothing had happened.
    pass(waits.PAID_OUT - 1);
    expect(view().turn?.figure).toBe(0);
    pass(1);
    expect(view()).toMatchObject({ round: 1, turn: { figure: 1 } });
  });

  test("is there only once per round, and leaves some cash", () => {
    const { board, untilGame, untilAsked, view, seen, cash } = start();
    untilGame("STEW");
    board.finishGame([[0], [1, 2, 3]], true);
    untilAsked(1, "DIE");
    const before = cash()[1] ?? 0;
    untilAsked(2, "DIE");
    const amount = rules.stewLeftovers;
    expect(seen("STEW_STARTED", "STEW_LEFTOVERS")).toEqual([
      { type: "STEW_STARTED", figure: 0 },
      { type: "STEW_LEFTOVERS", figure: 1, pad: 2, amount },
    ]);
    expect(cash()[1]).toBe(before + amount);

    untilGame("MINIGAME");
    board.finishGame([[0, 1, 2, 3]]);
    untilAsked(1, "DIE");
    expect(view().round).toBe(2);
    expect(view().isStewEaten).toBeUndefined();
    untilGame("STEW");
    expect(board.requestedGame?.leader).toBe(1);
  });

  test("does not give away who is in which team if nobody may know it", () => {
    const { board, untilGame, seen, pass } = start();
    expect(() => board.announceTeams()).toThrow();
    untilGame("STEW");
    board.announceTeams(undefined);
    pass(1);
    expect(seen("TEAMS_DRAWN")).toEqual([{ type: "TEAMS_DRAWN", figure: 0 }]);
  });
});

test("the payouts fit every number of figures", () => {
  const { fewestFigures, mostFigures, payouts } = rules;
  payouts.forEach((amounts, position) => {
    expect(amounts).toHaveLength(fewestFigures + position);
    expect(amounts).toEqual(amounts.toSorted((a, b) => b - a));
    expect(new Set(amounts).size).toBe(amounts.length);
  });
  expect(payouts.at(-1)).toHaveLength(mostFigures);
});

describe("the first turfs", () => {
  const start = (figureCount: number, seed: number) => {
    const board = new Board({
      figureCount,
      rounds: 5,
      random: createRandom(seed),
      now: 0,
    });
    return { board, view: board.viewFor(0), events: board.takeEvents() };
  };

  test("are dealt before the first turn, one for everybody", () => {
    const { board, events } = start(4, 1);
    const [round, ...first] = events;
    expect(round?.type).toBe("ROUND_STARTED");
    const pads: number[] = [];
    // Nobody gets one before everybody has seen the one before.
    for (let figure = 0; figure < 4; figure++) {
      const shown = figure ? board.takeEvents() : first;
      const [deal, ...others] = shown;
      expect(others).toEqual([]);
      if (deal?.type !== "TURF_DEALT") throw new Error("Nothing was dealt");
      expect(deal.figure).toBe(figure);
      pads.push(deal.pad);
      expect(board.viewFor(0).turfs).toEqual(
        pads.map((pad, owner) => ({ pad, owner, takeoverPrice: 12 })),
      );
      board.advance((figure + 1) * watchMs.TURF_DEALT);
    }
    const view = board.viewFor(0);
    expect(new Set(pads).size).toBe(4);
    for (const pad of pads) expect(districtMap.homes).toContain(pad);
    // Nobody has to pay for it, and all of them start together.
    expect(view.figures).toEqual(
      Array.from({ length: 4 }, () => ({
        pad: districtMap.startPad,
        cash: rules.startCash,
      })),
    );
    expect(board.takeEvents()).toEqual([{ type: "TURN_STARTED", figure: 0 }]);
  });

  test("are somewhere else in every session", () => {
    const pads = Array.from(
      { length: 30 },
      (_, seed) => start(2, seed).view.turfs[0]?.pad,
    );
    expect(new Set(pads)).toEqual(new Set(districtMap.homes));
  });

  test("are not dealt again in the second round", () => {
    const { board } = start(2, 3);
    let dealt = 0;
    for (let now = 0; board.viewFor(0).round < 3; now += 1000) {
      board.advance(now);
      board.finishGame([board.requestedGame?.figures ?? []]);
      dealt += board
        .takeEvents()
        .filter(({ type }) => type === "TURF_DEALT").length;
    }
    // The other one was dealt while it started.
    expect(dealt).toBe(1);
  });
});

describe("the final ranking", () => {
  /** Figures 0 and 1 may claim a turf in the first round. */
  function finish({ claims, last }: { claims: number[]; last: Ranking }) {
    const { board, untilOffered, untilPhase, playMinigame, view, seen } =
      startBoard({
        pads: ["CASH", "TURF", "TURF", ...fill(3)],
        dice: [[1, 2, 3], ...Array.from({ length: 4 }, () => [6, 6, 6])],
      });
    for (let round = 1; round <= 5; round++) {
      expect(view().round).toBe(round);
      expect(board.placements).toBeUndefined();
      if (round === 1) {
        for (const figure of claims) {
          untilOffered(figure, figure + 1);
          board.decide(figure, "TURF", figure + 1);
        }
      }
      playMinigame(round === 5 ? last : [[0, 1, 2]]);
      if (round < 5) untilPhase("ROLL");
    }
    expect(board.placements).toBeUndefined();
    board.advance(Infinity);
    expect(view().phase).toBe("FINISHED");
    const { placements } = board;
    expect(view().figures.map(({ placement }) => placement)).toEqual(
      placements,
    );
    expect(board.takeEvents().at(-1)).toEqual({ type: "FINISHED", placements });
    expect(seen("FINISHED")).toEqual([]);
    return placements;
  }

  test("most turfs win, even against more cash", () => {
    expect(finish({ claims: [1], last: [[0], [2], [1]] })?.[1]).toBe(1);
  });

  test("equal turfs are decided by cash", () => {
    // Figure 1 paid toll before it had a turf, so it has 4 cash less.
    expect(finish({ claims: [0, 1], last: [[0, 1], [2]] })).toEqual([1, 2, 3]);
  });

  test("equal turfs and equal cash share the placement", () => {
    // Nobody has a turf, but figure 2 gets the award for the most steps.
    expect(finish({ claims: [], last: [[0, 1], [2]] })).toEqual([2, 2, 1]);
  });
});

describe("invalid input", () => {
  test("only 2 to 6 figures and 5, 8 or 12 rounds are possible", () => {
    const create = (figureCount: number, rounds: number) => () =>
      new Board({
        figureCount,
        rounds: rounds as 5,
        random: createRandom(1),
        now: 0,
      });
    for (const figureCount of [2, 3, 4, 5, 6]) {
      expect(create(figureCount, 12)).not.toThrow();
    }
    for (const figureCount of [1, 7, 2.5]) {
      expect(create(figureCount, 5)).toThrow(RangeError);
    }
    expect(create(2, 6)).toThrow(RangeError);
  });

  test("is refused in every situation without changing anything", () => {
    const kinds: readonly DecisionKind[] = decisionKinds;
    const choices: Choice[] = [-1, 0, 1, 2, 3, 6, 7, 97, 999, 1.5, NaN, "PASS"];
    const situations = new Set<string>();
    let refused = 0;
    const onTick = (board: Board) => {
      const viewers = [0, 1, 2, 3, 4, 5];
      const before = viewers.map((figure) => board.viewFor(figure));
      for (const figure of [-1, ...viewers, 6]) {
        const open = board.decisionOf(figure);
        situations.add(open?.kind ?? board.viewFor(0).phase);
        for (const kind of kinds) {
          for (const choice of choices) {
            if (open?.kind === kind && open.options.includes(choice)) {
              continue;
            }
            if (board.decide(figure, kind, choice)) {
              throw new Error(`Accepted ${kind} ${choice} from ${figure}`);
            }
            refused++;
          }
        }
      }
      expect(viewers.map((figure) => board.viewFor(figure))).toEqual(before);
      expect(board.takeEvents()).toEqual([]);
    };
    // Not every item is sold in every game.
    for (const seed of [2, 3, 4, 5, 6, 7, 8, 9]) {
      playRandomly({ seed, figureCount: 6, rounds: 12, onTick });
    }
    expect(refused).toBeGreaterThan(1000);
    expect(situations).toEqual(
      new Set([
        ...kinds,
        "ROLL",
        "WALK",
        "PAD",
        "MINIGAME",
        "AWARDS",
        "FINISHED",
      ]),
    );
  });
});

/**
 * A whole game in the district with players who decide at random once per
 * second, and sometimes not at all.
 */
function playRandomly({
  seed,
  figureCount,
  rounds = 5,
  advancesPerSecond = 1,
  onTick,
}: {
  seed: number;
  figureCount: number;
  rounds?: 5 | 8 | 12;
  advancesPerSecond?: number;
  onTick?: (board: Board, events: readonly BoardEvent[]) => void;
}) {
  const board = new Board({
    figureCount,
    rounds,
    random: createRandom(seed),
    now: 0,
  });
  // Not the generator of the board, which has to stay the only one it uses.
  const random = createRandom(seed + 1_000_000);
  const allEvents: BoardEvent[] = [];
  const announced = new WeakSet<GameRequest>();
  for (let second = 1; !board.placements; second++) {
    if (second > 5000) throw new Error(`Game ${seed} never ends`);
    for (let part = 1; part <= advancesPerSecond; part++) {
      board.advance((second - 1 + part / advancesPerSecond) * 1000);
    }
    for (let figure = 0; figure < figureCount; figure++) {
      const open = board.decisionOf(figure);
      if (!open || random() < 0.3) continue;
      const choice = drawFrom(random, open.options);
      if (!board.decide(figure, open.kind, choice)) {
        throw new Error(`Refused ${open.kind} ${choice} in game ${seed}`);
      }
    }
    const game = board.requestedGame;
    if (game?.leader !== undefined && !announced.has(game)) {
      announced.add(game);
      const others = game.figures.filter((figure) => figure !== game.leader);
      board.announceTeams([[game.leader], others]);
    }
    if (game && random() < 0.5) {
      expect(board.finishGame(rankRandomly(game.figures, random))).toBe(true);
    }
    const events = board.takeEvents();
    allEvents.push(...events);
    onTick?.(board, events);
  }
  return { board, events: allEvents };
}

/** In any order, and with ties. */
function rankRandomly(figures: readonly number[], random: Random): Ranking {
  const groups: number[][] = figures.map(() => []);
  for (const figure of figures) {
    groups[drawInteger(random, 0, groups.length - 1)]?.push(figure);
  }
  return groups;
}

/** Knows only the events, like a browser that animates them. */
function createReplay(figureCount: number) {
  let round = 0;
  /** Everybody who had a turn in this round. The last one still has it. */
  let turns: number[] = [];
  const pads = Array.from({ length: figureCount }, () => districtMap.startPad);
  const cash = Array.from({ length: figureCount }, () => 10);
  const owners = new Map<number, number>();
  const towers = new Set<number>();
  /** Who has left soap where, and who has bet on whom. */
  const soaps = new Map<number, number>();
  let isOnSoap = false;
  const bets = new Map<number, number>();
  const lastWinners = new Set<number>();
  const tallies = pads.map(() => ({
    MINIGAMES_WON: 0,
    TRAPS: 0,
    TOLL_PAID: 0,
    DUELS: 0,
    STEPS: 0,
    KIOSK_CASH: 0,
  }));

  /** Counts on its own what the awards are about. */
  function count(event: BoardEvent) {
    const add = (figure: number, award: AwardKind, amount = 1) => {
      const tally = tallies[figure];
      if (tally) tally[award] += amount;
    };
    switch (event.type) {
      case "PAID_OUT":
        if (event.placement === 1) add(event.figure, "MINIGAMES_WON");
        return;
      case "TRAPPED":
        return add(event.figure, "TRAPS");
      case "TOLL_PAID":
        return add(event.figure, "TOLL_PAID", event.amount);
      case "DUEL_STARTED":
        add(event.challenger, "DUELS");
        return add(event.opponent, "DUELS");
      case "STEPPED":
        return add(event.figure, "STEPS");
      case "ITEM_BOUGHT":
        return add(event.figure, "KIOSK_CASH", event.price);
    }
  }

  function move(figure: number, from: number, to: number) {
    if (pads[figure] !== from) throw new Error(`${figure} is not on ${from}`);
    pads[figure] = to;
  }

  function pay(figure: number, amount: number) {
    cash[figure] = (cash[figure] ?? 0) + amount;
    if (cash[figure] < 0) throw new Error(`${figure} has negative cash`);
  }

  function apply(event: BoardEvent) {
    count(event);
    const isOwnTurn = !("figure" in event) || event.figure === turns.at(-1);
    if (
      !isOwnTurn &&
      ![
        "TURF_DEALT",
        "TURN_STARTED",
        "PAID_OUT",
        "BET_WON",
        "BET_LOST",
      ].includes(event.type)
    ) {
      throw new Error(`${event.type} of ${event.figure} during another turn`);
    }
    switch (event.type) {
      case "ROUND_STARTED":
        round = event.round;
        turns = [];
        return;
      case "TURF_DEALT":
        expect(owners.has(event.pad)).toBe(false);
        owners.set(event.pad, event.figure);
        return;
      case "TURN_STARTED":
        expect(isOnSoap).toBe(false);
        // Every bet is settled right after the minigame.
        if (turns.length === 0) expect(bets.size).toBe(0);
        expect(event.figure).toBe((round - 1 + turns.length) % figureCount);
        turns.push(event.figure);
        return;
      case "MINIGAME_STARTED":
        lastWinners.clear();
        return expect(turns).toHaveLength(figureCount);
      case "STEPPED":
        // Whoever stepped onto soap has to slip before the next step. Others may
        // have stood there before, or were carried there.
        expect(isOnSoap).toBe(false);
        isOnSoap = soaps.has(event.to);
        return move(event.figure, event.from, event.to);
      case "SOAP_LAID":
        expect(pads[event.figure]).toBe(event.pad);
        soaps.set(event.pad, event.figure);
        return;
      case "SOAP_SLIPPED":
        expect(pads[event.figure]).toBe(event.pad);
        expect(soaps.get(event.pad)).toBe(event.owner);
        soaps.delete(event.pad);
        expect(isOnSoap).toBe(true);
        isOnSoap = false;
        return;
      case "CASH_STOLEN":
        pay(event.other, -event.amount);
        return pay(event.figure, event.amount);
      case "BET_PLACED":
        bets.set(event.figure, event.other);
        return;
      case "BET_WON":
      case "BET_LOST":
        expect(bets.get(event.figure)).toBe(event.other);
        expect(lastWinners.has(event.other)).toBe(event.type === "BET_WON");
        bets.delete(event.figure);
        if (event.type === "BET_WON") pay(event.figure, event.amount);
        return;
      case "TURFS_TRADED":
        expect(owners.get(event.taken)).toBe(event.other);
        expect(owners.get(event.given)).toBe(event.figure);
        expect(towers.has(event.taken) || towers.has(event.given)).toBe(false);
        owners.set(event.taken, event.figure);
        owners.set(event.given, event.other);
        return;
      case "TRAPPED":
      case "CART_RIDDEN":
        return move(event.figure, event.from, event.to);
      case "SWAPPED":
        move(event.figure, event.from, event.to);
        return move(event.other, event.to, event.from);
      case "CASH_FOUND":
      case "STEW_LEFTOVERS":
        return pay(event.figure, event.amount);
      case "PAID_OUT":
        if (event.placement === 1) lastWinners.add(event.figure);
        return pay(event.figure, event.amount);
      case "TOLL_PAID":
        expect(owners.get(event.pad)).toBe(event.owner);
        pay(event.figure, -event.amount);
        return pay(event.owner, event.amount);
      case "DUEL_WON":
        pay(event.loser, -event.amount);
        return pay(event.winner, event.amount);
      case "ITEM_BOUGHT":
        return pay(event.figure, -event.price);
      case "TURF_EXTENDED":
        expect(owners.get(event.pad)).toBe(event.figure);
        expect(towers.has(event.pad)).toBe(false);
        towers.add(event.pad);
        return pay(event.figure, -event.price);
      case "TURF_CLAIMED":
      case "TURF_TAKEN_OVER":
        expect(owners.get(event.pad)).toBe(
          event.type === "TURF_CLAIMED" ? undefined : event.previousOwner,
        );
        pay(event.figure, -event.price);
        owners.set(event.pad, event.figure);
    }
  }

  return { pads, cash, owners, towers, tallies, apply };
}

describe("whole games", () => {
  test("the same seed and the same inputs lead to the same game", () => {
    const game = { seed: 42, figureCount: 4, rounds: 8 } as const;
    const { events, board } = playRandomly(game);
    expect(playRandomly(game).events).toEqual(events);
    // It must not matter how often the server lets time pass, either.
    const smooth = playRandomly({ ...game, advancesPerSecond: 30 });
    expect(smooth.events).toEqual(events);
    expect(smooth.board.viewFor(0)).toEqual(board.viewFor(0));
    expect(playRandomly({ ...game, seed: 43 }).events).not.toEqual(events);
  });

  test("the time without a call is made up for", () => {
    const play = (times: number[]) => {
      const board = new Board({
        figureCount: 2,
        rounds: 5,
        random: createRandom(3),
        now: 0,
      });
      for (const time of times) board.advance(time);
      return { events: board.takeEvents(), view: board.viewFor(0) };
    };
    const everySecond = Array.from({ length: 200 }, (_, second) => second);
    expect(play([199_000])).toEqual(
      play(everySecond.map((second) => second * 1000)),
    );
    // A clock that was set back does not turn back the game.
    expect(play([8000, 0])).toEqual(play([8000]));
    expect(play([8000, 0]).view.decision?.remainingMs).toBe(
      2 * watchMs.TURF_DEALT + rollingMs + firstLimitMs - 8000,
    );
  });

  test("2 to 6 random players finish 1000 games without an error", () => {
    const seenTypes = new Set<string>();
    for (const figureCount of [2, 3, 4, 5, 6]) {
      for (let seed = 1; seed <= 200; seed++) {
        const replay = createReplay(figureCount);
        const { board } = playRandomly({
          seed,
          figureCount,
          rounds: ([5, 8, 12] as const)[seed % 3],
          onTick: (board, events) => {
            for (const event of events) {
              seenTypes.add(event.type);
              replay.apply(event);
            }
            // Plain comparisons, because this runs tens of thousands of times.
            const { figures, turfs } = board.viewFor(0);
            const isExplained =
              figures.every(
                ({ pad, cash }, figure) =>
                  cash >= 0 &&
                  replay.cash[figure] === cash &&
                  replay.pads[figure] === pad,
              ) &&
              turfs.length === replay.owners.size &&
              new Set(turfs.map(({ pad }) => pad)).size === turfs.length &&
              turfs.every(
                ({ pad, owner, isExtended = false }) =>
                  replay.owners.get(pad) === owner &&
                  replay.towers.has(pad) === isExtended &&
                  districtMap.pads[pad]?.kind === "TURF",
              );
            if (!isExplained) {
              throw new Error(`The events of game ${seed} explain too little`);
            }
          },
        });

        const placements = board.placements ?? [];
        expect(placements).toHaveLength(figureCount);
        for (const placement of placements) {
          // As many as the number says are better, however many share it.
          expect(placements.filter((other) => other < placement).length).toBe(
            placement - 1,
          );
        }
        const { turfs, figures, awards = [], tallies } = board.viewFor(0);
        expect(tallies).toEqual(replay.tallies);
        for (const { award, figures, count } of awards) {
          // One against zero would not be a race.
          expect(count).toBeGreaterThanOrEqual(2);
          const counts = replay.tallies.map((tally) => tally[award]);
          expect(count).toBe(Math.max(...counts));
          expect(figures).toEqual(
            [...counts.keys()].filter((figure) => counts[figure] === count),
          );
        }
        const score = (figure: number) => {
          const own = turfs.filter(({ owner }) => owner === figure);
          const towers = own.filter(({ isExtended }) => isExtended);
          const ownCount = own.length + towers.length;
          const awardCount = awards.filter(({ figures }) =>
            figures.includes(figure),
          ).length;
          return (
            (ownCount + awardCount) * 1_000_000 +
            ownCount * 10_000 +
            (figures[figure]?.cash ?? 0)
          );
        };
        const byPlacement = placements
          .map((placement, figure) => ({ placement, score: score(figure) }))
          .sort((a, b) => b.score - a.score);
        expect(byPlacement.map(({ placement }) => placement)).toEqual(
          placements.toSorted((a, b) => a - b),
        );
      }
    }
    // Otherwise, the games would prove less than they seem to.
    // Only if everybody did everything just as often, see `show.test.ts`.
    seenTypes.add("AWARDS_MISSING");
    expect(seenTypes).toEqual(new Set(Object.keys(watchMs)));
  });
});
