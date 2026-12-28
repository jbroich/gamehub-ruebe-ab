import { describe, expect, test } from "vitest";
import { blackIce } from "../src/client/minigames/black-ice/black-ice.ts";
import {
  findLeaders,
  findTilt,
  listShownBlocks,
} from "../src/client/minigames/black-ice/shown-blocks.ts";
import type { Moment } from "../src/client/minigames/moment.ts";
import {
  blackIce as rules,
  createBlackIceRules,
  findDistance,
  findReach,
  IceRink,
} from "../src/shared/minigames/black-ice.ts";
import { idle } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

const names = ["Mia", "Jonas", "Lena"];
const pullFor = 13;

/** Three figures, of which the first two push one block in every turn. */
function playRound(steps: number) {
  const game = createBlackIceRules({ figureCount: 3, random: createRandom(2) });
  let { pawns } = game;
  for (let step = 1; step <= steps; step++) {
    const turn = game.rink.turns[game.rink.findTurn(step)];
    const age = step - (turn?.begins ?? 0);
    const inputs = pawns.map((_, position) => ({
      ...idle,
      jump: position < 2 && age > 1 && age <= pullFor - 5 * position,
    }));
    pawns = game.step(pawns, inputs, step);
  }
  const round = blackIce.start(game.details, 3);
  const moment = (changes: Partial<Moment> = {}): Moment => ({
    phase: "PLAYING",
    startsIn: 0,
    step: steps,
    seenStep: steps,
    pawns,
    winners: [],
    ...changes,
  });
  return { game, round, moment };
}

/** Until the points of the first game are in. */
const oneGame = (() => {
  const { game } = playRound(2 * rules.longestTurn + rules.longestSlide);
  return (game.details.counts[0] ?? 0) + 5;
})();

describe("what the page says", () => {
  test("the cards tell the points, and what comes on top of them", () => {
    const { round, moment } = playRound(100);
    const cards = names.map((_, position) =>
      round.describePawn(position, moment()),
    );
    expect(cards).toEqual(["0 + 3 Punkte", "0 + 2 Punkte", "0 Punkte"]);
  });

  test("once the points are in, they are part of the score", () => {
    const { round, moment } = playRound(oneGame);
    const cards = names.map((_, position) =>
      round.describePawn(position, moment()),
    );
    expect(cards.toSorted()).toEqual(["0 Punkte", "2 Punkte", "3 Punkte"]);
    expect(round.tellNews?.(moment(), names)).toMatch(/ holt 3 Punkte\.$/);
  });

  test("nobody misses that the last game counts twice", () => {
    const { game, round, moment } = playRound(5);
    const turns = [0, 1, 2, 3, 4].map((index) => ({
      begins: index * 50,
      ends: index * 50 + 40,
    }));
    round.update({ ...game.details, turns, counts: [80, 180] });
    const now = moment({ step: 215, seenStep: 211 });
    expect(round.tellNews?.(now, names)).toContain("doppelte Punkte");
    expect(round.readMeter(now)).toEqual({
      value: "1",
      caption: "Durchgang 3 von 3",
    });
  });
});

describe("what the page shows", () => {
  const behind = 9;

  test("the own block leaves at once, and all others when they were seen", () => {
    const { game } = playRound(100);
    const rink = new IceRink(game.details);
    rink.guessOnlyFor(0);
    const push = rink.findLatestPush(0);
    if (!push) throw new Error("Nobody has pushed");
    const show = (step: number, own: number) =>
      listShownBlocks(rink, { step, seenStep: step - behind }, own).filter(
        ({ owner }) => owner === 0,
      );
    expect(show(push.step, 0)).toHaveLength(1);
    expect(show(push.step + behind - 1, 1)).toHaveLength(0);
    // It never jumps, and in the end everybody sees the same.
    let before = show(push.step, 0)[0];
    for (let step = push.step; step < push.step + 70; step += 0.5) {
      const [block] = show(step, 0);
      if (!block || !before) throw new Error("The block is gone");
      const moved = Math.hypot(block.x - before.x, block.z - before.z);
      expect(moved).toBeLessThan(0.1);
      before = block;
    }
    expect(show(push.step + 70, 0)).toEqual(show(push.step + 70, 1));
  });

  test("the arrow ends where the block will come to rest", () => {
    const { game, moment } = playRound(6);
    const [pawn] = moment().pawns;
    if (!pawn) throw new Error("Nobody is there");
    const push = game.rink.preparePush(pawn, 0, 7);
    const [block] = game.rink.predict(push, 60);
    const reach = findReach(pawn.windUpSteps ?? 0);
    expect(block?.x).toBeCloseTo(push.x + pawn.facingX * reach, 1);
    expect(block?.z).toBeCloseTo(push.z + pawn.facingZ * reach, 1);
  });

  test("the signs stand above the best block of everybody", () => {
    const { game } = playRound(100);
    const leaders = findLeaders(game.rink, game.rink.blocksAt(100), 100);
    expect(leaders.map(({ points }) => points)).toEqual([3, 2]);
    const [first, second] = leaders.map(({ block }) => findDistance(block));
    expect(first).toBeLessThan(second ?? 0);
    expect(new Set(leaders.map(({ block }) => block.owner)).size).toBe(2);
  });

  test("the plate leans over until everything is in the water", () => {
    const begin = oneGame - 5 + rules.counting;
    const { game } = playRound(begin + rules.clearing + 2);
    const { rink } = game;
    const lying = rink.blocksAt(begin - 1);
    expect(lying.length).toBeGreaterThan(1);
    expect(rink.blocksAt(begin)).toEqual([]);
    const show = (step: number) =>
      listShownBlocks(rink, { step: step + behind, seenStep: step }, 0);
    expect(findTilt(rink, begin - 1)).toBe(0);
    expect(show(begin).map(({ id }) => id)).toEqual(lying.map(({ id }) => id));
    for (const [index, block] of show(begin).entries()) {
      expect(block.z).toBeCloseTo(lying[index]?.z ?? 0, 1);
    }
    expect(findTilt(rink, begin + 15)).toBeGreaterThan(0.4);
    // Right before the next blocks come, it lies flat and empty again.
    for (const { y } of show(begin + rules.clearing - 1)) {
      expect(y).toBeLessThan(-0.9);
    }
    expect(findTilt(rink, begin + rules.clearing)).toBe(0);
    expect(show(begin + rules.clearing)).toEqual([]);
  });
});
