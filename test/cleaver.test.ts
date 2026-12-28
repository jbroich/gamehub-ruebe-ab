import { describe, expect, test } from "vitest";
import {
  Board,
  cleaver,
  type CleaverDetails,
  createCleaverPawns,
  createCleaverRules,
  isSliced,
  lastStep,
  planBoard,
  readState,
} from "../src/shared/minigames/cleaver.ts";
import { countSmallerTeam } from "../src/shared/minigames/teams.ts";
import { packPawn, unpackPawn } from "../src/shared/messages.ts";
import {
  bodyRadius,
  idle,
  type Input,
  type Pawn,
} from "../src/shared/movement.ts";
import { createWanderers } from "./network.ts";

const figureCounts = [4, 6];
const right: Input = { ...idle, x: 1 };
const left: Input = { ...idle, x: -1 };
const strike: Input = { ...idle, jump: true };
const { announceSteps, fallSteps, downSteps, riseSteps } = cleaver;
const { homeX, flagX } = planBoard(4);
/** From the key until the blade is in the wood. */
const blowSteps = announceSteps + fallSteps;
const wholeBlow = blowSteps + downSteps + riseSteps + 1;

type Inputs = Readonly<Record<number, Input>>;

/** Everybody waits at home, except for those the test puts somewhere else. */
function startRound(
  figureCount = 4,
  places: Readonly<Record<number, Partial<Pawn>>> = {},
) {
  const rules = createCleaverRules({ figureCount });
  // The frame only knows the function, not the object it belongs to.
  const { step: play } = rules;
  let pawns = rules.pawns.map((pawn, position) => ({
    ...pawn,
    ...places[position],
  }));
  let step = 0;
  return {
    rules,
    board: rules.board,
    pawn: (position: number) => pawns[position] as Pawn,
    place(position: number, place: Partial<Pawn>) {
      pawns = pawns.map((pawn, index) =>
        index === position ? { ...pawn, ...place } : pawn,
      );
    },
    skipTo(next: number) {
      step = next;
    },
    pass(count: number, inputs: Inputs = {}) {
      for (; count > 0; count--) {
        step++;
        pawns = play(
          pawns,
          pawns.map((_, position) => inputs[position] ?? idle),
          step,
        );
      }
    },
  };
}

describe("the board", () => {
  test.each(figureCounts)("has cleavers above and runners on it (%i)", (n) => {
    const leaderCount = countSmallerTeam(n);
    const pawns = createCleaverPawns(n);
    expect(new Board(n).leaderCount).toBe(leaderCount);
    pawns.forEach((pawn, position) => {
      if (position < leaderCount) {
        expect(pawn.y).toBe(cleaver.hangingY);
        expect(readState(pawn)).toBe("HANGING");
      } else {
        expect(pawn.y).toBe(0);
        expect(pawn.x).toBeLessThan(planBoard(n).homeX - 0.2);
      }
      for (const other of pawns.slice(position + 1)) {
        const distance = Math.hypot(pawn.x - other.x, pawn.z - other.z);
        expect(distance).toBeGreaterThan(2 * bodyRadius);
      }
    });
  });

  test("is larger for six, but not deeper than it has to be", () => {
    const [small, large] = [planBoard(4), planBoard(6)];
    const areaOf = ({ halfWidth, halfDepth }: typeof small) =>
      halfWidth * halfDepth;
    expect(areaOf(large) / areaOf(small)).toBeCloseTo(1.5, 1);
  });

  test("only knows teams of these sizes", () => {
    expect(() => new Board(5)).toThrow(RangeError);
  });

  test("is safe at both ends, wherever the cleaver goes", () => {
    for (const way of [left, right]) {
      const { pass, pawn } = startRound();
      pass(120, { 0: way });
      const edge = Math.abs(pawn(0).x) + cleaver.blade.halfWidth;
      expect(edge).toBeLessThanOrEqual(flagX + 0.001);
      expect(edge).toBeGreaterThan(flagX - 0.1);
    }
  });
});

describe("a blow", () => {
  test("is announced, and only follows until it falls", () => {
    const { pass, pawn } = startRound();
    const { x } = pawn(0);
    pass(1, { 0: strike });
    expect(readState(pawn(0))).toBe("ANNOUNCED");
    pass(announceSteps - 1, { 0: right });
    const goal = pawn(0).x;
    expect(goal).toBeGreaterThan(x + 0.8);
    expect(pawn(0).y).toBeGreaterThan(cleaver.hangingY);
    pass(fallSteps, { 0: right });
    expect(pawn(0)).toMatchObject({ x: goal, y: 0 });
    // Half a second is enough to see it coming, even on a slow connection.
    expect(blowSteps).toBeGreaterThanOrEqual(15);
    pass(downSteps + riseSteps + 1);
    expect(readState(pawn(0))).toBe("HANGING");
    expect(pawn(0).y).toBe(cleaver.hangingY);
  });

  test("hits what is below the frame, and nobody next to it", () => {
    const { halfWidth, halfDepth } = cleaver.blade;
    const isHit = (x: number, z: number) => {
      const round = startRound(4, { 0: { x: 0, z: 0 } });
      round.pass(blowSteps - 1, { 0: strike });
      round.place(1, { x, z });
      round.pass(1);
      return isSliced(round.pawn(1));
    };
    expect(isHit(halfWidth, 0)).toBe(true);
    expect(isHit(0, halfDepth)).toBe(true);
    // Whoever only sticks out with an arm gets away.
    expect(isHit(halfWidth + bodyRadius * 0.8, 0)).toBe(false);
    expect(isHit(0, halfDepth + bodyRadius * 0.8)).toBe(false);
  });

  test("leaves notches, but not forever", () => {
    const { pass, board } = startRound();
    pass(wholeBlow, { 0: strike });
    expect(board.details.notches).toHaveLength(1);
    for (let blow = 0; blow < 12; blow++) {
      pass(6, { 0: blow % 2 ? left : right });
      pass(wholeBlow, { 0: strike });
    }
    expect(board.details.notches).toHaveLength(cleaver.mostNotches);
  });

  test("slices whoever is below it, also in the air", () => {
    for (const y of [0, 0.9]) {
      const round = startRound(4, { 0: { x: 1, z: 0 } });
      round.pass(blowSteps - 1, { 0: strike });
      round.place(1, { x: 1.2, z: 0.5, y, velocityY: 2, loot: 1 });
      expect(isSliced(round.pawn(1))).toBe(false);
      round.pass(1);
      expect(isSliced(round.pawn(1))).toBe(true);
      expect(round.pawn(1).loot).toBeUndefined();
      expect(round.board.details.blows.at(-1)).toMatchObject({ hits: [1] });
      expect(round.board.details.hits).toBe(1);
    }
  });

  test("puts them together again at home, soon enough", () => {
    const round = startRound(4, { 0: { x: 1 }, 1: { x: 1, z: 0 } });
    round.pass(blowSteps, { 0: strike });
    const place = round.pawn(1).x;
    round.pass(cleaver.slicedSteps - 1, { 1: right });
    expect(isSliced(round.pawn(1))).toBe(true);
    expect(round.pawn(1).x).toBe(place);
    round.pass(1, { 1: right });
    expect(isSliced(round.pawn(1))).toBe(false);
    expect(round.pawn(1).x).toBeLessThan(homeX);
    expect(cleaver.slicedSteps).toBeLessThan(90);
  });

  test("lets everybody next to it stumble who does not jump", () => {
    const beside = 1 + cleaver.blade.halfWidth + 0.6;
    const staggerOf = (pawn: Partial<Pawn>) => {
      const round = startRound(4, { 0: { x: 1, z: 0 } });
      round.pass(blowSteps - 1, { 0: strike });
      round.place(1, { x: beside, z: 0, ...pawn });
      round.pass(1);
      expect(isSliced(round.pawn(1))).toBe(false);
      return round.pawn(1).staggerSteps;
    };
    expect(staggerOf({})).toBe(cleaver.tremorSteps);
    expect(staggerOf({ y: 0.6, velocityY: 3 })).toBe(0);
    expect(staggerOf({ x: beside + 2 })).toBe(0);
  });
});

describe("a runner", () => {
  test("takes a flag at the far end and brings it home", () => {
    const { pass, pawn, board } = startRound(4, { 1: { x: flagX - 0.5 } });
    pass(10, { 1: right });
    expect(pawn(1).loot).toBe(1);
    expect(board.details.flags).toBe(0);
    pass(90, { 1: left });
    expect(pawn(1).loot).toBeUndefined();
    expect(board.details.flags).toBe(1);
  });

  test("gets there and back in a few seconds", () => {
    const { pass, board } = startRound();
    pass(66, { 1: right });
    pass(75, { 1: left });
    expect(board.details.flags).toBe(1);
  });
});

describe("the end", () => {
  test.each(figureCounts)("comes when the time is up (%i)", (figureCount) => {
    const { rules, board, pass } = startRound(figureCount);
    pass(lastStep - 1);
    expect(rules.isOver).toBe(false);
    pass(1);
    expect(rules.isOver).toBe(true);
    const everybody = [...Array(figureCount).keys()];
    expect(rules.rank()).toEqual([
      everybody.slice(0, board.leaderCount),
      everybody.slice(board.leaderCount),
    ]);
  });

  test("comes earlier with enough flags", () => {
    const { rules, board, pass } = startRound(4, {
      1: { x: homeX + 0.4, loot: 1 },
    });
    board.details = { ...board.details, flags: board.goal - 1 };
    pass(12, { 1: left });
    expect(rules.isOver).toBe(true);
    expect(rules.rank()).toEqual([[1, 2, 3], [0]]);
  });
});

test.each(figureCounts)("both sides come to the same result (%i)", (count) => {
  const rules = createCleaverRules({ figureCount: count });
  const page = new Board(count);
  const wander = createWanderers(6, { shoveShare: 0.3, jumpShare: 0.3 });
  const { step: play } = rules;
  let here: readonly Pawn[] = rules.pawns;
  let there: readonly Pawn[] = rules.pawns;
  for (let step = 1; step <= lastStep; step++) {
    const inputs = here.map((_, player) => {
      const input = wander(player, step * 33);
      return player < rules.board.leaderCount
        ? input
        : { ...input, x: step % 160 < 80 ? 1 : -1 };
    });
    // What a page knows is what the server said before this step.
    const text = JSON.stringify(rules.details);
    page.details = JSON.parse(text) as CleaverDetails;
    here = play(here, inputs, step);
    const packed = JSON.stringify(page.move(there, inputs, step).map(packPawn));
    there = (JSON.parse(packed) as ReturnType<typeof packPawn>[]).map(
      unpackPawn,
    );
    expect(there).toEqual(here);
  }
});
