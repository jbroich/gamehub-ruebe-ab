import { Vector3 } from "three";
import { describe, expect, test } from "vitest";
import { findLooks } from "../../../src/client/scene/board/looks.ts";
import {
  findMarks,
  findPadsInQuestion,
} from "../../../src/client/scene/board/marks.ts";
import { paymentsIn } from "../../../src/client/scene/board/payments.ts";
import {
  buildDie,
  restingDice,
} from "../../../src/client/scene/board/props.ts";
import {
  type LabelBox,
  spreadLabels,
} from "../../../src/client/scene/board/spread-labels.ts";
import { Part } from "../../../src/client/scene/ink/parts.ts";
import type { TurnView } from "../../../src/shared/board.ts";
import { gang } from "../../../src/shared/gang.ts";
import { Ledger } from "../../ledger.ts";
import { createBoard, playMatch } from "./stage.ts";

describe("labels", () => {
  const label = (
    x: number,
    y: number,
    direction: -1 | 1,
    isVisible = true,
  ): LabelBox => ({ x, y, width: 80, height: 24, direction, isVisible });

  function areApart(labels: readonly LabelBox[]): boolean {
    return labels.every((one, index) =>
      labels
        .slice(index + 1)
        .every(
          (other) =>
            Math.abs(one.x - other.x) >= 80 || Math.abs(one.y - other.y) >= 24,
        ),
    );
  }

  test("of six figures on the same pad are all readable", () => {
    const labels = [0, 12, 30, 41, 66, 90].map((x) => label(x, 100, -1));
    spreadLabels(labels);
    expect(areApart(labels)).toBe(true);
    expect(labels[0]).toMatchObject({ x: 0, y: 100 });
    for (const { y } of labels) expect(y).toBeLessThanOrEqual(100);
  });

  test("of options move down, those of names move up", () => {
    const labels = [label(0, 100, 1), label(10, 104, 1), label(20, 96, -1)];
    spreadLabels(labels);
    expect(labels[1]?.y).toBeGreaterThan(104);
    expect(labels[2]?.y).toBeLessThan(96);
    expect(areApart(labels)).toBe(true);
  });

  test("that nobody sees are in nobody's way", () => {
    const labels = [label(0, 100, -1, false), label(0, 100, -1)];
    spreadLabels(labels);
    expect(labels[1]?.y).toBe(100);
  });
});

describe("payments", () => {
  test("explain every change of cash during a game", () => {
    let paid: number[] | undefined;
    let ledger: Ledger | undefined;
    playMatch(4, 3, (_, board, events = []) => {
      ledger ??= new Ledger(board);
      paid ??= [...ledger.cash];
      for (const event of events) {
        ledger.add(event);
        for (const { figure, amount } of paymentsIn(event)) {
          expect(amount).not.toBe(0);
          paid[figure] = (paid[figure] ?? 0) + amount;
        }
      }
      expect(paid).toEqual(ledger.cash);
    });
  });
});

describe("dice", () => {
  test.each([1, 2, 3, 4, 5, 6])("lie with the number %i on top", (number) => {
    const die = buildDie();
    const resting = restingDice[number - 1];
    if (!resting) throw new Error(`Nobody knows how ${number} lies`);
    die.quaternion.copy(resting);
    die.updateMatrixWorld(true);
    let pipsOnTop = 0;
    die.traverse((part) => {
      if (!(part instanceof Part) || !part.isDecal) return;
      if (part.getWorldPosition(new Vector3()).y > 0.5) pipsOnTop++;
    });
    expect(pipsOnTop).toBe(number);
  });
});

describe("marks", () => {
  const board = createBoard([6, 9, 12, 9]);

  test("show both ways at a fork", () => {
    const marks = findMarks(
      { kind: "WAY", options: [7, 97], fallback: 7 },
      board,
    );
    expect(marks).toEqual([
      { choice: 7, option: 0, pad: 7 },
      { choice: 97, option: 1, pad: 97 },
    ]);
  });

  test("show everywhere a die may lead, but no pad twice", () => {
    const decision = { kind: "DIE", options: [1, 1], fallback: 1 } as const;
    expect(findMarks(decision, board).map(({ pad }) => pad)).toEqual([7, 97]);
  });

  test("show the turf in question, but not how to pass", () => {
    const options = [27, "PASS"] as const;
    expect(
      findMarks({ kind: "TURF", options, fallback: "PASS" }, board),
    ).toEqual([{ choice: 27, option: 0, pad: 27 }]);
  });

  test("let the others see what somebody thinks about", () => {
    const { figures } = board;
    const lookAt = (turn: Partial<TurnView>) =>
      findPadsInQuestion({
        figures,
        turn: { figure: 0, stepsLeft: 0, ...turn },
      });
    expect(lookAt({ dice: [1, 1], deciding: "DIE" })).toEqual([7, 97]);
    expect(lookAt({ deciding: "WAY" })).toEqual([7, 97]);
    expect(lookAt({ figure: 2, deciding: "TURF" })).toEqual([12]);
    expect(lookAt({ deciding: "SWAP" })).toEqual([]);
    expect(lookAt({ dice: [1, 1], picked: 1 })).toEqual([]);
    expect(findPadsInQuestion({ figures })).toEqual([]);
  });

  test("show every opponent, even if two stand on the same pad", () => {
    const options = [1, 2, 3, "PASS"] as const;
    const marks = findMarks({ kind: "DUEL", options, fallback: "PASS" }, board);
    expect(marks.map(({ figure, pad }) => [figure, pad])).toEqual([
      [1, 9],
      [2, 12],
      [3, 9],
    ]);
  });
});

describe("the looks", () => {
  test("give every character a color of their own", () => {
    const colors = findLooks([...gang.keys()]).map(({ color }) => color);
    expect(new Set(colors).size).toBe(gang.length);
  });

  test("follow the character and not the number of the figure", () => {
    expect(findLooks([3, 1, 0]).map(({ name }) => name)).toEqual([
      "SPLITTER",
      "ZUNDER",
      "KNARZ",
    ]);
  });
});
