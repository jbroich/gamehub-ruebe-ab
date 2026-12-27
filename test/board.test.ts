import { describe, expect, test } from "vitest";
import { Board, type Ranking } from "../src/server/board.ts";
import {
  districtMap,
  rules,
  type BoardEvent,
  type BoardMap,
  type Choice,
  type DecisionKind,
} from "../src/shared/board.ts";
import type { PadKind } from "../src/shared/map.ts";
import {
  createRandom,
  drawFrom,
  drawInteger,
  type Random,
} from "../src/shared/random.ts";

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
    // The first one is no target for a trap on an odd pad.
    trapTargets: [5, 4],
  };
}

/** A board whose dice are known and whose clock only moves when told to. */
function startBoard({
  pads,
  forks,
  dice,
}: {
  pads: readonly PadKind[];
  forks?: Record<number, readonly number[]>;
  /** One list per round with two dice, or twice the same one, per figure. */
  dice: readonly (readonly (number | readonly [number, number])[])[];
}) {
  const faces = dice.flat().flatMap((die) => [die, die].flat().slice(0, 2));
  const board = new Board({
    figureCount: dice[0]?.length ?? 0,
    rounds: 5,
    random: () => ((faces.shift() ?? 1) - 0.5) / 6,
    now: 0,
    map: createMap(pads, forks),
  });
  const events: BoardEvent[] = [];
  let now = 0;

  function pass(milliseconds: number) {
    now += milliseconds;
    board.advance(now);
    events.push(...board.takeEvents());
  }

  function passUntil(isReached: () => boolean) {
    for (let tries = 0; tries < 1000; tries++) {
      if (isReached()) return;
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
    /** Everyone takes the higher die. */
    pickDice: () =>
      dice[0]?.forEach((_, figure) => {
        const fallback = board.decisionOf(figure)?.fallback ?? "PASS";
        expect(board.decide(figure, "DIE", fallback)).toBe(true);
      }),
    untilAsked: (figure: number, kind: DecisionKind) =>
      passUntil(() => board.decisionOf(figure)?.kind === kind),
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

describe("rolling", () => {
  test("everyone starts at the same pad with 10 cash and two dice", () => {
    const { view } = startBoard({
      pads: fill(6),
      dice: [
        [
          [2, 5],
          [6, 1],
        ],
      ],
    });
    expect(view(1)).toEqual({
      you: 1,
      round: 1,
      rounds: 5,
      phase: "ROLL",
      figures: [
        { pad: 0, cash: 10, stepsLeft: 0, deciding: "DIE" },
        { pad: 0, cash: 10, stepsLeft: 0, deciding: "DIE" },
      ],
      turfs: [],
      decision: {
        kind: "DIE",
        options: [6, 1],
        fallback: 6,
        remainingMs: 20_000,
      },
    });
  });

  test("nobody learns what another one picked before everyone has", () => {
    const [low, high] = [2, 5].map((die) => {
      const game = startBoard({
        pads: fill(6),
        dice: [
          [
            [1, 3],
            [2, 5],
            [4, 6],
          ],
        ],
      });
      game.board.takeEvents();
      expect(game.board.decide(1, "DIE", die)).toBe(true);
      return game;
    });
    if (!low || !high) throw new Error("Both games have to run");
    // Whatever Figure 1 picked, the others see exactly the same.
    for (const viewer of [0, 2]) {
      expect(low.view(viewer)).toEqual(high.view(viewer));
      expect(low.view(viewer).figures[1]).toEqual({
        pad: 0,
        cash: 10,
        stepsLeft: 0,
      });
      expect(low.view(viewer).figures[2]?.deciding).toBe("DIE");
    }
    expect(low.board.takeEvents()).toEqual([]);
    expect(low.view(1).figures[1]?.picked).toBe(2);

    low.board.decide(0, "DIE", 1);
    expect(low.view(0).figures[1]?.picked).toBeUndefined();
    low.board.decide(2, "DIE", 6);
    expect(low.view(0).figures.map(({ picked }) => picked)).toEqual([1, 2, 6]);
    expect(low.board.takeEvents()).toEqual([
      { type: "ROLLED", figure: 0, dice: [1, 3], picked: 1 },
      { type: "ROLLED", figure: 1, dice: [2, 5], picked: 2 },
      { type: "ROLLED", figure: 2, dice: [4, 6], picked: 6 },
    ]);
  });

  test("after 20 seconds, the higher die is picked", () => {
    const { board, pass, view } = startBoard({
      pads: fill(6),
      dice: [
        [
          [2, 5],
          [4, 1],
        ],
      ],
    });
    board.decide(0, "DIE", 2);
    pass(19_999);
    expect(view(1)).toMatchObject({
      phase: "ROLL",
      decision: { remainingMs: 1 },
    });
    pass(1);
    expect(view()).toMatchObject({
      phase: "WALK",
      figures: [{ picked: 2 }, { picked: 4 }],
    });
  });
});

describe("walking", () => {
  test("all figures walk at the same time, one pad per step", () => {
    const { pickDice, pass, positions, seen, view } = startBoard({
      pads: fill(6),
      dice: [[1, 3]],
    });
    pickDice();
    pass(799);
    expect(positions()).toEqual([0, 0]);
    pass(1);
    expect(positions()).toEqual([1, 1]);
    expect(view().figures.map(({ stepsLeft }) => stepsLeft)).toEqual([0, 2]);
    pass(400);
    expect(positions()).toEqual([1, 2]);
    expect(view().phase).toBe("WALK");
    pass(400);
    expect(positions()).toEqual([1, 3]);
    expect(view().phase).toBe("PADS");
    expect(seen("STEPPED")).toEqual([
      { type: "STEPPED", figure: 0, from: 0, to: 1 },
      { type: "STEPPED", figure: 1, from: 0, to: 1 },
      { type: "STEPPED", figure: 1, from: 1, to: 2 },
      { type: "STEPPED", figure: 1, from: 2, to: 3 },
    ]);
  });

  test("a figure chooses at every fork, the others keep walking", () => {
    const { board, pickDice, pass, positions, view } = startBoard({
      pads: fill(8),
      forks: { 1: [2, 4], 5: [6, 0] },
      dice: [[5, 1, 4]],
    });
    pickDice();
    pass(1200);
    expect(positions()).toEqual([1, 1, 1]);
    // Figure 1 has no step left, so the fork does not matter to it.
    expect(view().figures.map(({ deciding }) => deciding)).toEqual([
      "WAY",
      undefined,
      "WAY",
    ]);
    expect(board.decisionOf(0)).toEqual({
      kind: "WAY",
      options: [2, 4],
      fallback: 2,
    });
    expect(board.decide(2, "WAY", 2)).toBe(true);
    pass(800);
    expect(positions()).toEqual([1, 1, 4]);

    expect(board.decide(0, "WAY", 4)).toBe(true);
    pass(800);
    expect(positions()).toEqual([5, 1, 4]);
    // An answer to the first fork is too late for the second one.
    expect(board.decide(0, "WAY", 4)).toBe(false);
    expect(board.decide(0, "WAY", 0)).toBe(true);
    pass(400);
    expect(positions()).toEqual([1, 1, 4]);
    expect(view().phase).toBe("PADS");
  });

  test("after 10 seconds at a fork, the first way is taken", () => {
    const { pickDice, pass, positions, view } = startBoard({
      pads: fill(6),
      forks: { 0: [3, 1] },
      dice: [[1, 1]],
    });
    pickDice();
    pass(800 + 9999);
    expect(positions()).toEqual([0, 0]);
    expect(view().decision?.remainingMs).toBe(1);
    pass(1);
    expect(positions()).toEqual([3, 3]);
  });
});

describe("a turf", () => {
  const pads: PadKind[] = ["CASH", "TURF", ...fill(4)];

  test("is claimed for 8 cash, and not without an answer", () => {
    const { board, pickDice, untilAsked, pass, cash, seen, view } = startBoard({
      pads,
      dice: [[1, 1]],
    });
    pickDice();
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
    expect(seen("TURF_CLAIMED", "TURF_TAKEN_OVER")).toEqual([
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
    const { board, pickDice, untilAsked, playMinigame, cash, seen } = game;
    pickDice();
    untilAsked(0, "TURF");
    board.decide(0, "TURF", 1);
    // 12 cash are more than Figure 1 has, so it is not even asked.
    playMinigame([[0], [1]]);
    expect(cash()).toEqual([2 + 10, 10 + 6]);

    // Now Figure 1 comes first. It pays the toll before it takes over.
    pickDice();
    untilAsked(1, "TURF");
    expect(board.decisionOf(1)?.price).toBe(12);
    board.decide(1, "TURF", 1);
    expect(cash()).toEqual([12 + 2, 16 - 2 - 12]);
    playMinigame([[0], [1]]);

    pickDice();
    untilAsked(0, "TURF");
    expect(board.decisionOf(0)?.price).toBe(16);
    board.decide(0, "TURF", 1);
    expect(game.view().turfs).toEqual([
      { pad: 1, owner: 0, takeoverPrice: 20 },
    ]);
    expect(cash()).toEqual([24 - 2 - 16, 8 + 2]);
    game.pass(0);
    expect(seen("TURF_CLAIMED", "TURF_TAKEN_OVER")).toEqual([
      { type: "TURF_CLAIMED", figure: 0, pad: 1, price: 8 },
      {
        type: "TURF_TAKEN_OVER",
        figure: 1,
        previousOwner: 0,
        pad: 1,
        price: 12,
      },
      {
        type: "TURF_TAKEN_OVER",
        figure: 0,
        previousOwner: 1,
        pad: 1,
        price: 16,
      },
    ]);
  });

  test("is only offered to those who can pay the whole price", () => {
    const poor = startBoard({
      pads: ["CASH", "DUEL", "TURF", ...fill(3)],
      dice: [[1, 2]],
    });
    poor.pickDice();
    poor.untilAsked(0, "DUEL");
    poor.board.decide(0, "DUEL", 1);
    poor.board.finishGame([[0], [1]]);
    expect(poor.cash()).toEqual([13, 7]);
    poor.pass(800);
    expect(poor.board.decisionOf(1)).toBeUndefined();

    const exact = startBoard({
      pads: ["CASH", "TURF", "TURF", ...fill(3)],
      dice: [
        [1, 2],
        [1, 5],
      ],
    });
    exact.pickDice();
    for (const figure of [0, 1]) {
      exact.untilAsked(figure, "TURF");
      exact.board.decide(figure, "TURF", figure + 1);
    }
    exact.playMinigame([[0], [1]]);
    exact.pickDice();
    // Both stop on the turf of the other one and pay each other the toll.
    exact.untilAsked(0, "TURF");
    expect(exact.cash()).toEqual([12, 8]);
    expect(exact.board.decide(0, "TURF", 2)).toBe(true);
    expect(exact.cash()).toEqual([0, 8]);
  });

  test("costs its owner nothing, neither toll nor another decision", () => {
    const { board, pickDice, untilAsked, playMinigame, cash, seen, view } =
      startBoard({
        pads,
        dice: [
          [1, 2],
          [6, 1],
        ],
      });
    pickDice();
    untilAsked(0, "TURF");
    board.decide(0, "TURF", 1);
    playMinigame([[0], [1]]);
    pickDice();
    seen();
    playMinigame([[0], [1]]);
    expect(seen("TOLL_PAID")).toEqual([]);
    expect(view().figures[0]?.pad).toBe(1);
    expect(cash()[0]).toBe(2 + 10 + 10);
  });

  test("nobody pays more toll than they have", () => {
    const { board, pickDice, untilAsked, playMinigame, cash, seen, ...game } =
      startBoard({
        pads: ["CASH", ...fill(4, "TURF"), "CASH"],
        dice: [
          [2, 3, 4, 1],
          [1, 1, 1, 3],
        ],
      });
    pickDice();
    for (const [figure, pad] of [2, 3, 4, 1].entries()) {
      untilAsked(figure, "TURF");
      board.decide(figure, "TURF", pad);
    }
    playMinigame([[0], [1], [2], [3]]);
    expect(cash()).toEqual([12, 8, 5, 3]);

    // Figure 3 passes two foreign turfs and stops on the third one.
    pickDice();
    seen();
    game.untilPhase("PADS");
    const tolls = seen("TOLL_PAID").filter(({ figure }) => figure === 3);
    expect(tolls).toEqual([
      { type: "TOLL_PAID", figure: 3, owner: 0, pad: 2, amount: 2 },
      { type: "TOLL_PAID", figure: 3, owner: 1, pad: 3, amount: 1 },
      { type: "TOLL_PAID", figure: 3, owner: 2, pad: 4, amount: 0 },
    ]);
    // The others paid 2 cash to each other as well.
    expect(cash()).toEqual([12 + 2 - 2, 8 + 1 + 2 - 2, 5 + 2, 0]);
  });
});

describe("the other pads", () => {
  test("a cash pad brings 3 cash, in an order that rotates", () => {
    const { pickDice, playMinigame, cash, seen } = startBoard({
      pads: fill(6),
      dice: [
        [1, 2, 3],
        [1, 1, 1],
      ],
    });
    pickDice();
    playMinigame([[0, 1, 2]]);
    expect(cash()).toEqual([23, 23, 23]);
    expect(seen("CASH_FOUND")).toEqual([
      { type: "CASH_FOUND", figure: 0, pad: 1, amount: 3 },
      { type: "CASH_FOUND", figure: 1, pad: 2, amount: 3 },
      { type: "CASH_FOUND", figure: 2, pad: 3, amount: 3 },
    ]);
    pickDice();
    playMinigame([[0, 1, 2]]);
    expect(seen("CASH_FOUND").map(({ figure }) => figure)).toEqual([1, 2, 0]);
  });

  test("a swap triggers nothing, and takes no pad from anyone", () => {
    const { board, pickDice, untilAsked, ...game } = startBoard({
      pads: ["CASH", "SWAP", "TURF", ...fill(3)],
      dice: [[1, 2, 3]],
    });
    pickDice();
    untilAsked(0, "SWAP");
    expect(board.decisionOf(0)?.options).toEqual([1, 2, "PASS"]);
    expect(board.decide(0, "SWAP", 0)).toBe(false);
    expect(board.decide(0, "SWAP", 1)).toBe(true);
    expect(game.positions()).toEqual([2, 1, 3]);
    // Figure 1 walked to the turf, so it is the one who may claim it.
    untilAsked(1, "TURF");
    expect(board.decisionOf(0)).toBeUndefined();
    board.decide(1, "TURF", 2);
    game.untilPhase("MINIGAME");
    expect(game.cash()).toEqual([10, 2, 13]);
    expect(game.seen("SWAPPED")).toEqual([
      { type: "SWAPPED", figure: 0, other: 1, from: 1, to: 2 },
    ]);
  });

  test("a swap onto a foreign turf costs no toll", () => {
    const { board, pickDice, untilAsked, ...game } = startBoard({
      pads: ["CASH", "TURF", "SWAP", ...fill(3)],
      dice: [[1, 2]],
    });
    pickDice();
    untilAsked(0, "TURF");
    board.decide(0, "TURF", 1);
    untilAsked(1, "SWAP");
    board.decide(1, "SWAP", 0);
    game.untilPhase("MINIGAME");
    expect(game.positions()).toEqual([2, 1]);
    expect(game.cash()).toEqual([2, 10]);
  });

  test("no answer means no swap and no duel", () => {
    const { pickDice, untilPhase, positions, seen } = startBoard({
      pads: ["CASH", "SWAP", "DUEL", ...fill(3)],
      dice: [[1, 2]],
    });
    pickDice();
    untilPhase("MINIGAME");
    expect(positions()).toEqual([1, 2]);
    expect(seen("SWAPPED", "DUEL_STARTED")).toEqual([]);
  });

  test("a duel asks for a winner and moves up to 3 cash", () => {
    const { board, pickDice, untilAsked, ...game } = startBoard({
      pads: ["CASH", "DUEL", "TURF", ...fill(3)],
      dice: [
        [2, 1],
        [6, 5],
      ],
    });
    pickDice();
    untilAsked(0, "TURF");
    board.decide(0, "TURF", 2);
    untilAsked(1, "DUEL");
    expect(board.decide(1, "DUEL", 0)).toBe(true);
    const request = { kind: "DUEL", figures: [1, 0] };
    expect(board.requestedGame).toEqual(request);
    expect(game.view().game).toEqual(request);
    // The board waits as long as the duel takes.
    game.pass(60_000);
    expect(game.view().phase).toBe("PADS");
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
      { ranking: [[1], [0]], expected: [7, 16] },
      { ranking: [[0, 1]], expected: [10, 13] },
    ]) {
      const { board, pickDice, untilAsked, ...game } = startBoard({
        pads: ["CASH", "DUEL", ...fill(4)],
        dice: [[1, 2]],
      });
      pickDice();
      untilAsked(0, "DUEL");
      board.decide(0, "DUEL", 1);
      expect(board.finishGame(ranking)).toBe(true);
      game.untilPhase("MINIGAME");
      expect(game.cash()).toEqual(expected);
    }
  });

  test("a trap carries the figure into another area without an effect", () => {
    const { pickDice, untilPhase, positions, cash, seen } = startBoard({
      pads: ["CASH", "TRAP", ...fill(4)],
      dice: [[1, 1]],
    });
    pickDice();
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
  });
});

describe("the minigame", () => {
  test.each([
    { ranking: [[2], [0], [3], [1]], payouts: [6, 1, 10, 3] },
    { ranking: [[2, 0], [3], [1]], payouts: [10, 1, 10, 3] },
    { ranking: [[1], [0, 2, 3]], payouts: [6, 10, 6, 6] },
    { ranking: [[0, 1, 2, 3]], payouts: [10, 10, 10, 10] },
    { ranking: [[1], [0]], payouts: [6, 10] },
    { ranking: [[1], [0], [2]], payouts: [6, 10, 3] },
    { ranking: [[4], [3], [2], [1], [0]], payouts: [1, 2, 4, 7, 10] },
    { ranking: [[5], [0], [4], [1], [3], [2]], payouts: [7, 3, 1, 2, 5, 10] },
    { ranking: [[5], [0, 4], [1, 2, 3]], payouts: [7, 3, 3, 3, 7, 10] },
  ])("$ranking pays $payouts", ({ ranking, payouts }) => {
    const { pickDice, playMinigame, cash, view } = startBoard({
      pads: fill(6),
      dice: [payouts.map(() => 1)],
    });
    pickDice();
    playMinigame(ranking);
    expect(cash()).toEqual(payouts.map((amount) => 13 + amount));
    expect(view()).toMatchObject({ round: 2, phase: "ROLL" });
  });

  test("only a complete ranking counts, and only when it is asked for", () => {
    const { board, pickDice, untilGame, view } = startBoard({
      pads: fill(6),
      dice: [[1, 1, 1]],
    });
    expect(board.finishGame([[0], [1], [2]])).toBe(false);
    pickDice();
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

test("the payouts fit every number of figures", () => {
  const { fewestFigures, mostFigures, payouts } = rules;
  payouts.forEach((amounts, position) => {
    expect(amounts).toHaveLength(fewestFigures + position);
    expect(amounts).toEqual(amounts.toSorted((a, b) => b - a));
    expect(new Set(amounts).size).toBe(amounts.length);
  });
  expect(payouts.at(-1)).toHaveLength(mostFigures);
});

describe("the final ranking", () => {
  /** Figures 0 and 1 may claim a turf in the first round. */
  function finish({ claims, last }: { claims: number[]; last: Ranking }) {
    const { board, pickDice, untilAsked, playMinigame, view, seen } =
      startBoard({
        pads: ["CASH", "TURF", "TURF", ...fill(3)],
        dice: [[1, 2, 3], ...Array.from({ length: 4 }, () => [6, 6, 6])],
      });
    for (let round = 1; round <= 5; round++) {
      expect(view().round).toBe(round);
      expect(board.placements).toBeUndefined();
      pickDice();
      if (round === 1) {
        for (const figure of claims) {
          untilAsked(figure, "TURF");
          board.decide(figure, "TURF", figure + 1);
        }
      }
      playMinigame(round === 5 ? last : [[0, 1, 2]]);
    }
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
    expect(finish({ claims: [0, 1], last: [[1], [0], [2]] })).toEqual([
      2, 1, 3,
    ]);
  });

  test("equal turfs and equal cash share the placement", () => {
    expect(finish({ claims: [0, 1], last: [[0, 1], [2]] })).toEqual([1, 1, 3]);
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
    const kinds: DecisionKind[] = ["DIE", "WAY", "TURF", "SWAP", "DUEL"];
    const choices: Choice[] = [-1, 0, 1, 2, 3, 6, 7, 97, 999, 1.5, NaN, "PASS"];
    const situations = new Set<string>();
    let refused = 0;
    playRandomly({
      seed: 1,
      figureCount: 6,
      rounds: 12,
      onTick: (board) => {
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
      },
    });
    expect(refused).toBeGreaterThan(1000);
    expect(situations).toEqual(
      new Set([...kinds, "ROLL", "WALK", "PADS", "MINIGAME", "FINISHED"]),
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
  const pads = Array.from({ length: figureCount }, () => 0);
  const cash = Array.from({ length: figureCount }, () => 10);
  const owners = new Map<number, number>();

  function move(figure: number, from: number, to: number) {
    if (pads[figure] !== from) throw new Error(`${figure} is not on ${from}`);
    pads[figure] = to;
  }

  function pay(figure: number, amount: number) {
    cash[figure] = (cash[figure] ?? 0) + amount;
    if (cash[figure] < 0) throw new Error(`${figure} has negative cash`);
  }

  function apply(event: BoardEvent) {
    switch (event.type) {
      case "STEPPED":
      case "TRAPPED":
        return move(event.figure, event.from, event.to);
      case "SWAPPED":
        move(event.figure, event.from, event.to);
        return move(event.other, event.to, event.from);
      case "CASH_FOUND":
      case "PAID_OUT":
        return pay(event.figure, event.amount);
      case "TOLL_PAID":
        expect(owners.get(event.pad)).toBe(event.owner);
        pay(event.figure, -event.amount);
        return pay(event.owner, event.amount);
      case "DUEL_WON":
        pay(event.loser, -event.amount);
        return pay(event.winner, event.amount);
      case "TURF_CLAIMED":
      case "TURF_TAKEN_OVER":
        expect(owners.get(event.pad)).toBe(
          event.type === "TURF_CLAIMED" ? undefined : event.previousOwner,
        );
        pay(event.figure, -event.price);
        owners.set(event.pad, event.figure);
    }
  }

  return { pads, cash, owners, apply };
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
    expect(play([5000, 0])).toEqual(play([5000]));
    expect(play([5000, 0]).view.decision?.remainingMs).toBe(15_000);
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
                ({ pad, owner }) =>
                  replay.owners.get(pad) === owner &&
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
        const { turfs, figures } = board.viewFor(0);
        const score = (figure: number) =>
          turfs.filter(({ owner }) => owner === figure).length * 10_000 +
          (figures[figure]?.cash ?? 0);
        const byPlacement = placements
          .map((placement, figure) => ({ placement, score: score(figure) }))
          .sort((a, b) => b.score - a.score);
        expect(byPlacement.map(({ placement }) => placement)).toEqual(
          placements.toSorted((a, b) => a - b),
        );
      }
    }
    // Otherwise, the games would prove less than they seem to.
    expect(seenTypes.size).toBe(15);
  });
});
