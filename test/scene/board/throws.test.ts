import { describe, expect, test } from "vitest";
import { characterNameOf } from "../../../src/client/characters.ts";
import { BoardShow } from "../../../src/client/scene/board/board-show.ts";
import {
  judge,
  settleMsOf,
  throwPlans,
  touchesOf,
} from "../../../src/client/scene/board/throws.ts";
import { figureNames } from "../../../src/client/scene/figures/cast.ts";
import {
  type BoardEvent,
  type BoardView,
  type Dice,
  type TurnView,
  watchMs,
} from "../../../src/shared/board.ts";
import { createBoard, findDice, readDie, TestStage } from "./stage.ts";

const frameMs = 20;
const everybody = figureNames.map((name) => {
  for (let character = 0; ; character++) {
    if (characterNameOf(character) === name) return { name, character };
  }
});

/** One figure alone on the board, with a clock that waits for the test. */
function open(character: number, board: BoardView) {
  const stage = new TestStage();
  let now = 0;
  const show = new BoardShow(stage, board, [character], () => now);
  const run = (milliseconds: number, look = () => {}) => {
    for (const end = now + milliseconds; now < end;) {
      now += frameMs;
      stage.advance(frameMs / 1000);
      look();
    }
  };
  const [figure] = stage.figures;
  if (!figure) throw new Error("Nobody is there");
  return { stage, show, run, figure };
}

const boardOf = (pad: number, turn: Partial<TurnView> = {}) =>
  createBoard([pad], { turn: { figure: 0, stepsLeft: 0, ...turn } });

describe.each(everybody)("$name", ({ name, character }) => {
  const plan = throwPlans[name];

  test.each([2, 3])("throws %i dice in time", (count) => {
    expect(settleMsOf(plan, count)).toBeLessThanOrEqual(watchMs.ROLLED);
    for (let index = 0; index < count; index++) {
      const leftAt = plan.releaseMs + index * plan.betweenMs;
      const touches = touchesOf(plan, index);
      expect(touches).toHaveLength(3);
      expect(touches).toEqual(touches.toSorted((one, other) => one - other));
      expect(touches[0]).toBeGreaterThan(leftAt + 200);
    }
  });

  test("shows the numbers as soon as somebody may choose", () => {
    const dice = [4, 1] as const;
    const { stage, show, run, figure } = open(character, boardOf(5));
    show.receive(boardOf(5, { dice }), [{ type: "ROLLED", figure: 0, dice }]);
    run(plan.releaseMs);
    expect(figure.action).toBe("ROLL");
    // The dice never fall through the ground.
    let lowest = Infinity;
    run(watchMs.ROLLED - plan.releaseMs, () => {
      for (const { position, visible } of findDice(stage)) {
        if (visible) lowest = Math.min(lowest, position.y);
      }
    });
    expect(lowest).toBeGreaterThan(0.3);
    expect(figure.action).not.toBe("ROLL");
    run(300);
    const read = findDice(stage).map((die) => readDie(stage, die));
    expect(read).toEqual([...dice]);
  });

  test("is done with it even if the bots are in a hurry", () => {
    const dice = [3, 6] as const;
    const { stage, show, run, figure } = open(character, boardOf(5));
    const events: BoardEvent[] = [
      { type: "ROLLED", figure: 0, dice },
      { type: "PICKED", figure: 0, die: 3 },
      { type: "STEPPED", figure: 0, from: 5, to: 6 },
      { type: "STEPPED", figure: 0, from: 6, to: 7 },
      { type: "STEPPED", figure: 0, from: 7, to: 8 },
    ];
    const over = boardOf(8, { dice, picked: 3, stepsLeft: 0 });
    show.receive(over, events);
    const slowly = events.reduce((sum, { type }) => sum + watchMs[type], 0);
    let needed = 0;
    run(slowly, () => {
      if (show.timeLeft > 0) needed += frameMs;
    });
    // Whatever waits for so long is shown at a faster pace.
    expect(needed).toBeLessThan(slowly * 0.8);
    run(1500);
    expect(show.isAtRest).toBe(true);
    expect(show.findStandings()).toEqual([8]);
    expect(figure.action).toBe("STAND");
    // Neither a die nor a crate, a flame or a coin is left behind.
    expect(findDice(stage).filter(({ visible }) => visible)).toEqual([]);
    expect(stage.pieces.filter(({ visible }) => visible)).toEqual([]);
  });

  test("throws a third die as well, and gets rid of the others", () => {
    // Only with an item, but whoever has it gets to see all of them.
    const dice = [2, 5, 4] as readonly number[] as Dice;
    const { stage, show, run } = open(character, boardOf(5));
    show.receive(boardOf(5, { dice }), [{ type: "ROLLED", figure: 0, dice }]);
    run(watchMs.ROLLED + 350);
    const readAll = () =>
      findDice(stage)
        .filter(({ visible }) => visible)
        .map((die) => readDie(stage, die));
    expect(readAll()).toEqual([...dice]);
    show.receive(boardOf(5, { dice, picked: 5, stepsLeft: 5 }), [
      { type: "PICKED", figure: 0, die: 5 },
    ]);
    run(800);
    expect(readAll()).toEqual([5]);
  });

  test.each([
    [[6, 2], "CHEER"],
    [[1, 3], "SULK"],
    [[5, 5], "DOUBLE_TAKE"],
    [[4, 2], "STAND"],
  ] as const)("has an opinion about %j", (dice, action) => {
    const { show, run, figure } = open(character, boardOf(5));
    show.receive(boardOf(5, { dice }), [{ type: "ROLLED", figure: 0, dice }]);
    run(watchMs.ROLLED + 100);
    expect(figure.action).toBe(action);
    // It does not last forever.
    run(3000);
    expect(figure.action).toBe("STAND");
  });
});

test("three dice are judged by the best one", () => {
  expect(judge([2, 1, 6])).toBe("HIGH");
  expect(judge([2, 1, 3])).toBe("LOW");
  expect(judge([4, 4, 4])).toBe("DOUBLE");
  expect(judge([4, 4, 2])).toBe("FAIR");
});
