import { describe, expect, test } from "vitest";
import {
  blackIce,
  createBlackIceRules,
  findAimKeys,
  findBestDistance,
  findDistance,
  findPoints,
  findReach,
  IceRink,
  type IceBlock,
} from "../src/shared/minigames/black-ice.ts";
import { isResting } from "../src/shared/minigames/loose-things.ts";
import {
  idle,
  stepsPerSecond,
  type Input,
  type Pawn,
} from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

type Steer = (pawn: Pawn, step: number, position: number) => Input;

const hold: Input = { ...idle, jump: true };
/** With up to four figures. */
const home = blackIce.plateRadius + blackIce.homeDistance;
const toCenter = home - blackIce.blockDistance;
/** With this much strength, a block stops right in the middle. */
const toMiddle = findWindUp(toCenter);

function findWindUp(reach: number): number {
  const steps = Array.from({ length: blackIce.windUp }, (_, count) => count);
  const missing = (count: number) => Math.abs(findReach(count) - reach);
  return steps.toSorted((one, other) => missing(one) - missing(other))[0] ?? 0;
}

/** @param isAimed Whether everybody looks at the middle with every new block. */
function start(figureCount = 4, seed = 1, isAimed = true) {
  const rules = createBlackIceRules({
    figureCount,
    random: createRandom(seed),
  });
  let { pawns } = rules;
  const homes = pawns;
  let step = 0;
  const lookAtMiddle = () => {
    pawns = pawns.map((pawn, position) => {
      const { facingX, facingZ } = homes[position] ?? pawn;
      return { ...pawn, facingX, facingZ };
    });
  };
  const play = (steps: number, steer: Steer = () => idle) => {
    for (let count = 0; count < steps; count++) {
      step++;
      pawns = rules.step(
        pawns,
        pawns.map((pawn, position) => steer(pawn, step, position)),
        step,
      );
      const isFresh = rules.rink.turns.some(
        ({ begins }) => begins === step - 1,
      );
      if (isAimed && isFresh) lookAtMiddle();
    }
    return pawns;
  };
  const { rink } = rules;
  return {
    rules,
    rink,
    play,
    /** Lets some of them push at the same time, everybody else waits. */
    push(steps: number, ...positions: number[]) {
      play(steps, (_, __, position) =>
        positions.includes(position) ? hold : idle,
      );
      play(1);
    },
    /** Waits until the turn with this number begins. */
    waitFor(turn: number) {
      while (rink.findTurn(step) < turn && !rules.isOver) play(1);
    },
    get step() {
      return step;
    },
    get pawns() {
      return pawns;
    },
    get blocks() {
      return rink.blocksAt(step);
    },
  };
}

describe.each([2, 3, 4, 5, 6])("with %i figures", (figureCount) => {
  test("everybody stands equally far away and looks at the middle", () => {
    const { pawns, rink } = start(figureCount);
    expect(pawns).toHaveLength(figureCount);
    const gaps = pawns.map((pawn) => {
      expect(findDistance(pawn)).toBeCloseTo(
        rink.plateRadius + blackIce.homeDistance,
        2,
      );
      expect(pawn.facingX * findDistance(pawn)).toBeCloseTo(-pawn.x, 1);
      expect(pawn.facingZ * findDistance(pawn)).toBeCloseTo(-pawn.z, 1);
      const others = pawns.filter((other) => other !== pawn);
      return Math.min(
        ...others.map(({ x, z }) => Math.hypot(x - pawn.x, z - pawn.z)),
      );
    });
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(0.01);
  });

  test("whoever is closest in every game wins", () => {
    const game = start(figureCount);
    const best = figureCount - 1;
    for (let turn = 0; !game.rules.isOver; turn++) {
      game.waitFor(turn);
      if (game.rules.isOver) break;
      // Only one of them gets to the middle, and only with the second block.
      const isSecond = turn % blackIce.turnsPerGame === 1;
      const { plateRadius } = game.rink;
      const { homeDistance, blockDistance } = blackIce;
      const strength = findWindUp(plateRadius + homeDistance - blockDistance);
      const everybodyElse = [...game.pawns.keys()].slice(0, best);
      if (isSecond) game.push(strength, best);
      else game.push(strength - 5, ...everybodyElse);
    }
    const ranking = game.rules.rank();
    expect(ranking[0]).toEqual([best]);
    expect(ranking.flat().toSorted()).toEqual([...game.pawns.keys()]);
    expect(game.rink.counts).toHaveLength(blackIce.gameCount);
    // Three points, three points, and the double of it in the end.
    expect(game.rink.scoreAt(game.step)[best]).toBe(12);
  });
});

describe("a block", () => {
  test("goes where the arrow points, and as far as the strength says", () => {
    for (const steps of [6, toMiddle, toMiddle + 4]) {
      const game = start();
      game.push(steps, 0);
      const pawn = game.pawns[0] as Pawn;
      const from = game.blocks[0];
      game.play(3 * stepsPerSecond);
      const [block] = game.blocks;
      if (!from || !block) throw new Error("There is no block");
      const way = { x: block.x - from.x, z: block.z - from.z };
      expect(way.x * pawn.facingZ - way.z * pawn.facingX).toBeCloseTo(0, 1);
      expect(isResting(block)).toBe(true);
      expect(findDistance(way)).toBeCloseTo(findReach(steps), 0);
    }
  });

  test("needs strength, and too much of it is less again", () => {
    expect(findReach(0)).toBe(blackIce.shortestReach);
    expect(findReach(blackIce.windUp)).toBe(blackIce.longestReach);
    expect(findReach(blackIce.windUp * 2)).toBe(blackIce.shortestReach);
    expect(findReach(blackIce.windUp * 1.5)).toBeCloseTo(
      findReach(blackIce.windUp * 0.5),
    );
  });

  test("that is pushed too hard ends up in the water", () => {
    const game = start();
    game.push(blackIce.windUp, 0);
    game.play(3 * stepsPerSecond);
    expect(game.blocks).toEqual([]);
    expect(findBestDistance(game.blocks, 0)).toBe(Infinity);
  });

  test("that is hardly pushed at all breaks through the thin ice", () => {
    const game = start();
    game.push(1, 0);
    while (!isResting(game.blocks[0] as IceBlock)) game.play(1);
    const { creaks, ...block } = game.blocks[0] as IceBlock;
    expect(findDistance(block)).toBeGreaterThan(blackIce.firmRadius);
    expect(findDistance(block)).toBeLessThan(blackIce.plateRadius);
    expect(creaks).toBeLessThan(3);
    game.play(blackIce.creaking - 4);
    expect(game.blocks[0]).toMatchObject({ x: block.x, y: 0, z: block.z });
    game.play(6);
    expect(game.blocks[0]?.y).toBeLessThan(0);
    game.play(stepsPerSecond);
    expect(game.blocks).toEqual([]);
  });

  test("that has broken through is in nobody's way", () => {
    const game = start(2);
    game.push(1, 0);
    game.waitFor(1);
    game.push(toMiddle, 0);
    game.play(2 * stepsPerSecond);
    expect(findBestDistance(game.blocks, 0)).toBeLessThan(0.3);
  });

  test("shoves away what lies in the middle, even off the thick ice", () => {
    const game = start(2);
    game.push(toMiddle, 0);
    game.waitFor(1);
    const before = findBestDistance(game.blocks, 0);
    expect(before).toBeLessThan(0.3);
    expect(findPoints(game.blocks, 2)).toEqual([3, 0]);
    game.push(findWindUp(toCenter + 2.4), 1);
    while (game.rink.counts.length === 0) game.play(1);
    expect(findBestDistance(game.blocks, 0)).toBe(Infinity);
    expect(findPoints(game.blocks, 2)[0]).toBe(0);
  });

  test("is the only one of its turn, and needs a new press", () => {
    const game = start();
    game.push(10, 0);
    game.play(30);
    game.push(10, 0);
    expect(game.blocks).toHaveLength(1);
    game.play(blackIce.longestTurn + 40 - game.step, () => hold);
    expect(game.rink.findTurn(game.step)).toBe(1);
    expect(game.rink.hasBlock(0, game.step)).toBe(true);
    for (const pawn of game.pawns) expect(pawn.windUpSteps).toBeUndefined();
    game.play(1);
    for (const pawn of game.play(3, () => hold)) {
      expect(pawn.windUpSteps).toBe(3);
    }
  });

  test("goes off when the time is up, but only if somebody holds it", () => {
    const game = start();
    game.play(blackIce.longestTurn - 1, (_, step, position) =>
      position === 2 && step > 100 ? hold : idle,
    );
    expect(game.rules.details.pushes).toMatchObject([
      { position: 2, step: blackIce.longestTurn - 1 },
    ]);
  });
});

describe("the points", () => {
  const lie = (owner: number, x: number, y = 0): IceBlock => ({
    id: owner,
    owner,
    isFresh: false,
    creaks: 0,
    x,
    y,
    z: 0,
    velocityX: 0,
    velocityY: 0,
    velocityZ: 0,
  });

  test("only count the best block of everybody, and only the best three", () => {
    const blocks = [
      lie(0, 1),
      lie(0, 0.2),
      lie(1, 0.6),
      lie(2, 1.5),
      lie(3, 2),
    ];
    expect(findPoints(blocks, 5)).toEqual([3, 2, 1, 0, 0]);
  });

  test("are shared by whoever is equally close, but never for nothing", () => {
    expect(findPoints([lie(0, 1), lie(1, -1)], 4)).toEqual([3, 3, 0, 0]);
    expect(findPoints([lie(0, 1, -0.5)], 2)).toEqual([0, 0]);
  });

  test("count twice in the last game", () => {
    const game = start(2);
    for (let turn = 0; turn < blackIce.gameCount * 2; turn += 2) {
      game.waitFor(turn);
      game.push(toMiddle, turn === 4 ? 1 : 0);
    }
    while (!game.rules.isOver) game.play(1);
    expect(game.rink.scoreAt(game.step)).toEqual([6, 6]);
    // With the same points, the last game decides.
    expect(game.rules.rank()).toEqual([[1], [0]]);
  });
});

describe("a turn", () => {
  test("ends sooner once everybody has pushed", () => {
    const game = start(3);
    game.push(12, 0, 1);
    expect(game.rink.turns).toEqual([
      { begins: 0, ends: blackIce.longestTurn },
    ]);
    game.push(12, 2);
    const next = game.step + blackIce.breather;
    expect(game.rink.turns).toEqual([{ begins: 0, ends: next }]);
    game.waitFor(1);
    expect(game.step).toBe(next);
    expect(game.rink.hasBlock(0, game.step)).toBe(true);
  });

  test("after the last one, everything has to lie still before it counts", () => {
    const game = start(2);
    game.waitFor(1);
    game.push(toMiddle, 0, 1);
    while (game.rink.counts.length === 0) game.play(1);
    expect(game.rink.isQuiet(game.blocks)).toBe(true);
    expect(game.rink.isCounted(game.step)).toBe(true);
    const [count = 0] = game.rink.counts;
    const points = game.rink.pointsAt(count);
    game.play(blackIce.counting);
    // Then the ice is empty, and the next game begins a moment later.
    expect(game.blocks).toEqual([]);
    expect(game.rink.scoreAt(game.step)).toEqual(points);
    game.waitFor(2);
    expect(game.step - count).toBe(blackIce.counting + blackIce.clearing);
    expect(game.rink.isCounted(game.step)).toBe(false);
  });

  test("nobody has to push, but then nobody wins", () => {
    const game = start(4);
    while (!game.rules.isOver) game.play(1);
    expect(game.step / stepsPerSecond).toBeLessThan(45);
    expect(game.rules.rank()).toEqual([[0, 1, 2, 3]]);
  });
});

describe("aiming", () => {
  test("left and right turn the arrow to the left and right of the screen", () => {
    for (const figureCount of [3, 4, 5, 6]) {
      const { pawns, play } = start(figureCount);
      const turned = play(3, () => ({ ...idle, x: 1 }));
      turned.forEach((pawn, position) => {
        const home = pawns[position] as Pawn;
        // At the sides, that depends on who looks.
        if (Math.abs(home.facingZ) < 0.3) return;
        const change = pawn.facingX - home.facingX;
        expect(change).toBeGreaterThan(0);
      });
    }
  });

  test("up and down do the same for whoever stands at the side", () => {
    const { pawns, play } = start(2);
    const turned = play(5, () => ({ ...idle, z: 1 }));
    turned.forEach((pawn, position) => {
      expect(pawn.facingZ).toBeGreaterThan(0.05);
      expect(pawn.facingX).toBeCloseTo(pawns[position]?.facingX ?? 0, 1);
    });
  });

  test("the keys a bot uses turn the face to the side it wants", () => {
    for (const figureCount of [2, 3, 4, 5, 6]) {
      for (const side of [-1, 1]) {
        const { pawns, play } = start(figureCount);
        const turned = play(4, (_, __, position) =>
          findAimKeys(pawns[position] as Pawn, side),
        );
        turned.forEach((pawn, position) => {
          const home = pawns[position] as Pawn;
          const sine =
            home.facingZ * pawn.facingX - home.facingX * pawn.facingZ;
          expect(Math.sign(sine)).toBe(side);
        });
      }
    }
  });

  test("everybody has to aim again with every new block", () => {
    for (const figureCount of [2, 6]) {
      const game = start(figureCount, 1, false);
      const homes = game.pawns;
      const angles = [0, 1, 2].flatMap((turn) => {
        game.waitFor(turn);
        game.play(1);
        return game.pawns.map(({ facingX, facingZ }, position) => {
          const home = homes[position] as Pawn;
          return Math.asin(home.facingZ * facingX - home.facingX * facingZ);
        });
      });
      const { least, most } = blackIce.slip;
      for (const angle of angles) {
        expect(Math.abs(angle)).toBeGreaterThan(least * 0.95);
        expect(Math.abs(angle)).toBeLessThan(most * 1.05);
      }
      expect(new Set(angles).size).toBe(angles.length);
      expect(new Set(angles.map(Math.sign)).size).toBe(2);
    }
  });

  test("nobody can turn away from the ice", () => {
    const { pawns, play } = start(6);
    const turned = play(400, (_, __, position) =>
      findAimKeys(pawns[position] as Pawn, 1),
    );
    turned.forEach((pawn, position) => {
      const home = pawns[position] as Pawn;
      const cosine = pawn.facingX * home.facingX + pawn.facingZ * home.facingZ;
      expect(cosine).toBeGreaterThan(blackIce.widestAim - 0.01);
      expect(cosine).toBeLessThan(blackIce.widestAim + 0.1);
    });
  });
});

describe("a page", () => {
  /** A round with many pushes, and what the server says after each step. */
  function record() {
    const game = start(4, 3, false);
    const messages: { step: number; details: string; pawns: Pawn[] }[] = [];
    const steer: Steer = (_, step, position) => ({
      ...idle,
      x: (step >> 3) % 3 === position % 3 ? 1 : 0,
      jump: (step + 17 * position) % 60 < 14 + 3 * position,
    });
    while (!game.rules.isOver) {
      game.play(1, steer);
      messages.push({
        step: game.step,
        details: JSON.stringify(game.rules.details),
        pawns: [...game.pawns],
      });
    }
    return { game, messages, steer };
  }

  test("calculates the same blocks as the server", () => {
    const { game, messages } = record();
    const [first] = messages;
    const rink = new IceRink(JSON.parse(first?.details ?? "") as never);
    rink.guessOnlyFor(-1);
    for (const { step, details } of messages) {
      rink.learn(JSON.parse(details) as never);
      expect(rink.blocksAt(step)).toEqual(game.rink.blocksAt(step));
      expect(rink.scoreAt(step)).toEqual(game.rink.scoreAt(step));
    }
    expect(game.rules.details.pushes.length).toBeGreaterThan(15);
  });

  test("knows its own push at once, and only that one", () => {
    const { game, messages, steer } = record();
    const own = 1;
    const ahead = 9;
    const [first] = messages;
    const rink = new IceRink(JSON.parse(first?.details ?? "") as never);
    rink.guessOnlyFor(own);
    let guessed = 0;
    for (const { step, details, pawns: known } of messages.slice(0, -ahead)) {
      rink.learn(JSON.parse(details) as never);
      // Like the prediction, which plays all steps that are not confirmed.
      let pawns: Pawn[] = known;
      for (let next = step + 1; next <= step + ahead; next++) {
        const inputs = pawns.map((pawn, position) =>
          position === own ? steer(pawn, next, position) : idle,
        );
        pawns = rink.move(pawns, inputs, next);
      }
      const truth = game.rules.details.pushes.findLast(
        (push) => push.position === own && push.step <= step + ahead,
      );
      const seen = rink.findLatestPush(own);
      if (truth && truth.step > step) guessed++;
      expect(seen).toEqual(truth);
      const others = game.rules.details.pushes.filter(
        (push) => push.position === 0 && push.step <= step,
      );
      expect(rink.findLatestPush(0)).toEqual(others.at(-1));
      expect(pawns[own]).toEqual(messages[step + ahead - 1]?.pawns[own]);
    }
    expect(guessed).toBeGreaterThan(20);
  });
});
