import { describe, expect, test } from "vitest";
import {
  findAimLength,
  findFuse,
  showYard,
} from "../src/client/minigames/potato-cannon/shown-yard.ts";
import {
  createPotatoCannonRules,
  potatoCannon as numbers,
  Yard,
  type PotatoCannonDetails,
} from "../src/shared/minigames/potato-cannon.ts";
import {
  bodyRadius,
  idle,
  type Input,
  type Pawn,
} from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { potatoCannonDemo } from "../src/client/minigames/potato-cannon/demo.ts";
import { createReporter } from "../src/client/minigames/potato-cannon/shown-yard.ts";
import type { Moment } from "../src/client/minigames/moment.ts";

type Steer = (pawn: Pawn, position: number, step: number) => Input;

const fire: Input = { ...idle, jump: true };

function start(figureCount = 4, seed = 1) {
  const rules = createPotatoCannonRules({
    figureCount,
    random: createRandom(seed),
  });
  let pawns: Pawn[] = [...rules.pawns];
  let step = 0;
  return {
    rules,
    yard: rules.yard,
    play(steps: number, steer: Steer = () => idle) {
      for (let count = 0; count < steps && !rules.isOver; count++) {
        step++;
        pawns = rules.step(
          pawns,
          pawns.map((pawn, position) => steer(pawn, position, step)),
          step,
        );
      }
    },
    /** Puts somebody somewhere, as if they had run there. */
    place(position: number, x: number, z: number) {
      pawns = pawns.map((pawn, index) =>
        index === position ? { ...pawn, x, z } : pawn,
      );
    },
    get step() {
      return step;
    },
    get pawns() {
      return pawns;
    },
    get state() {
      return rules.yard.stateAt(step);
    },
  };
}

/** A yard in which nothing stands between the cannon and one place. */
function startOpen(x: number): { game: ReturnType<typeof start>; z: number } {
  for (let seed = 0; seed < 100; seed++) {
    const game = start(4, seed);
    for (let z = -2.9; z <= 2.9; z += 0.1) {
      const isOpen = game.yard.covers.every((cover) => {
        const share = (numbers.pivotX - cover.x) / (numbers.pivotX - x);
        return Math.abs(z * share - cover.z) > numbers.cover.halfDepth + 0.35;
      });
      if (isOpen) return { game, z };
    }
  }
  throw new Error("There is no way through");
}

const aimAt =
  (yard: Yard, x: number, z: number): Steer =>
  (pawn, position) => {
    if (!yard.isGunner(position)) return idle;
    const pivot = yard.pivotOf(position);
    const missing = pawn.facingX * (z - pivot.z) - pawn.facingZ * (x - pivot.x);
    return { ...idle, z: Math.abs(missing) < 0.1 ? 0 : -Math.sign(missing) };
  };

describe.each([4, 6])("with %i figures", (figureCount) => {
  test("the smaller team stands on the wall and the others at the start", () => {
    const { yard, pawns } = start(figureCount);
    expect(yard.gunnerCount).toBe(figureCount === 4 ? 1 : 2);
    pawns.forEach((pawn, position) => {
      if (yard.isGunner(position)) {
        expect(pawn.y).toBe(numbers.wallHeight);
        expect(pawn.x).toBeGreaterThan(numbers.wallX);
        expect(pawn.facingX).toBe(-1);
      } else {
        expect(pawn).toMatchObject({ x: numbers.startX, y: 0 });
        expect(Math.abs(pawn.z)).toBeLessThan(numbers.halfDepth - bodyRadius);
      }
    });
  });

  test("the cannon wins if nobody does anything", () => {
    const game = start(figureCount);
    game.play(numbers.gameSteps + 5);
    expect(game.step).toBe(numbers.gameSteps);
    expect(game.rules.rank()[0]).toEqual(figureCount === 4 ? [0] : [0, 1]);
    expect(game.rules.rank().flat()).toHaveLength(figureCount);
  });

  test("the wall falls once enough stones are gone, and takes the cannon along", () => {
    const game = start(figureCount);
    const { yard } = game;
    const last = figureCount - 1;
    for (let stone = 0; stone < numbers.stones; stone++) {
      expect(game.rules.isOver).toBe(false);
      game.place(last, numbers.wallX - 0.8, 0);
      game.play(12, (_, position) =>
        position === last ? { ...idle, x: 1 } : idle,
      );
      // Everybody else needs the flight back, this one is just put there.
      if (stone < numbers.stones - 1) {
        game.play(numbers.flight + numbers.daze + 1);
      }
    }
    expect(yard.knocksUntil(game.step)).toHaveLength(numbers.stones);
    expect(game.rules.isOver).toBe(true);
    expect(game.rules.rank()[0]).toContain(last);
    let { pawns } = game;
    for (let step = 1; step < 30; step++) {
      pawns = game.rules.step(pawns, [], game.step + step);
    }
    expect(pawns[0]?.y).toBe(0);
    // Whoever did it may watch.
    expect(pawns[last]?.x).toBeGreaterThan(numbers.wallX - 2);
  });
});

describe("a shot", () => {
  test("is known before it leaves the barrel, and then flies ahead", () => {
    const { game, z } = startOpen(numbers.startX);
    game.play(40, aimAt(game.yard, numbers.startX, z));
    game.play(1, (_, position) => (position === 0 ? fire : idle));
    expect(game.rules.details.shots).toHaveLength(1);
    game.play(numbers.fuse - 1);
    expect(game.state.potatoes).toHaveLength(0);
    game.play(1);
    expect(game.state.potatoes).toHaveLength(1);
    const before = game.state.potatoes[0];
    game.play(6);
    const after = game.state.potatoes[0];
    expect(before?.x).toBeGreaterThan(numbers.wallX - 1);
    expect(after?.x).toBeLessThan((before?.x ?? 0) - 2);
  });

  test("locks the barrel while the fuse burns", () => {
    const game = start();
    const turn: Steer = (_, position) =>
      position === 0 ? { ...fire, z: 1 } : idle;
    game.play(1, turn);
    const { facingZ } = game.pawns[0] as Pawn;
    game.play(numbers.fuse, turn);
    expect(game.pawns[0]?.facingZ).toBe(facingZ);
    // Then the shot kicks it aside, and it turns again.
    game.play(1, turn);
    const kicked = game.pawns[0]?.facingZ ?? 0;
    expect(Math.abs(kicked - facingZ)).toBeGreaterThan(0.1);
    game.play(10, turn);
    expect(game.pawns[0]?.facingZ).toBeGreaterThan(kicked + 0.05);
  });

  test("needs time to load, even with the key held down", () => {
    const game = start();
    game.play(4 * game.yard.reload, () => fire);
    expect(game.rules.details.shots).toHaveLength(4);
  });

  test("breaks the cover it hits, one crate after the other", () => {
    const game = start();
    const { yard } = game;
    const { x, z } = yard.pivotOf(0);
    // The first one that the cannon sees, but not too close to it.
    const target = yard.covers.findIndex((cover) => {
      const distance = Math.hypot(cover.x - x, cover.z - z);
      const gunner = {
        ...(game.pawns[0] as Pawn),
        facingX: (cover.x - x) / distance,
        facingZ: (cover.z - z) / distance,
      };
      const crates = yard.covers.map(() => 2);
      const length = findAimLength(yard, gunner, 0, crates);
      return cover.column === 1 && length > distance - 1;
    });
    const cover = yard.covers[target];
    if (!cover) throw new Error("There is no cover");
    const heights = [];
    for (let shot = 0; shot < 3; shot++) {
      game.play(40, aimAt(yard, cover.x, cover.z));
      game.play(1, (_, position) => (position === 0 ? fire : idle));
      game.play(40);
      heights.push(game.state.crates[target]);
    }
    expect(heights).toEqual([1, 0, 0]);
    expect(game.yard.obstaclesAt(game.step)).toHaveLength(
      yard.covers.length - 1,
    );
  });

  test("throws somebody back to the start, covered in mash", () => {
    const x = 1.5;
    const { game, z } = startOpen(x);
    game.place(1, x, z);
    game.play(40, aimAt(game.yard, x, z));
    game.play(1, (_, position) => (position === 0 ? fire : idle));
    game.play(numbers.fuse + 14);
    expect(game.rules.details.hits).toMatchObject([{ position: 1 }]);
    expect(game.state.potatoes).toHaveLength(0);
    // Nobody can do anything about it while they fly.
    const run: Steer = (_, position) =>
      position === 1 ? { ...idle, x: 1, jump: true } : idle;
    expect(game.pawns[1]?.y).toBeGreaterThan(0);
    game.play(numbers.flight, run);
    expect(game.pawns[1]?.x).toBeCloseTo(numbers.startX, 0);
    expect(game.pawns[1]?.y).toBe(0);
    game.play(numbers.daze + 5, run);
    expect(game.pawns[1]?.x).toBeGreaterThan(numbers.startX);
  });

  test("hits nobody who jumps over it once it rolls", () => {
    const hitsFor = (steer: Steer) => {
      const { game, z } = startOpen(numbers.startX);
      game.place(1, numbers.startX, z);
      game.play(45, aimAt(game.yard, numbers.startX, z));
      game.play(1, (_, position) => (position === 0 ? fire : idle));
      let isJumping = false;
      game.play(60, (pawn, position, step) => {
        if (position !== 1) return idle;
        const [potato] = game.yard.stateAt(step - 1).potatoes;
        isJumping ||= potato !== undefined && potato.x < pawn.x + 4.4;
        return isJumping ? steer(pawn, position, step) : idle;
      });
      const { hits } = game.rules.details;
      return hits.filter(({ position }) => position === 1).length;
    };
    expect(hitsFor(() => idle)).toBe(1);
    expect(hitsFor(() => ({ ...idle, jump: true }))).toBe(0);
  });
});

describe("tricks", () => {
  test("whoever never aims does not hit the same place again", () => {
    const game = start(4);
    game.play(200, (_, position) =>
      position === 0 ? { ...idle, jump: game.step % 2 === 0 } : idle,
    );
    const { shots } = game.rules.details;
    const directions = shots.map(({ directionZ }) => directionZ);
    expect(directions.length).toBeGreaterThan(4);
    expect(new Set(directions).size).toBe(directions.length);
    const { least, most } = numbers.kick;
    for (const [index, direction] of directions.slice(1).entries()) {
      const kick = Math.abs(direction - (directions[index] ?? 0));
      expect(kick).toBeGreaterThan(least / 2);
      expect(kick).toBeLessThan(most * 1.1);
    }
  });

  test("nobody can hop all the time", () => {
    const game = start(4);
    let jumpCount = 0;
    let wasOnGround = true;
    for (let count = 0; count < 2 * numbers.jumpRest; count++) {
      game.play(1, (_, position, step) =>
        position === 1 ? { ...idle, jump: step % 2 === 0 } : idle,
      );
      const isOnGround = game.pawns[1]?.y === 0;
      if (wasOnGround && !isOnGround) jumpCount++;
      wasOnGround = isOnGround;
    }
    expect(jumpCount).toBe(2);
  });
});

describe("a page", () => {
  /** Everybody runs and shoots, and the server says something in every step. */
  function record() {
    const game = start(4, 5);
    const steer: Steer = (_, position, step) => ({
      ...idle,
      x: position === 0 ? 0 : 1,
      z: ((step >> 4) + position) % 3 === 0 ? 1 : (step >> 5) % 2 ? -1 : 0,
      jump: position === 0 && step % 30 < 20,
    });
    const messages: { step: number; details: string; pawns: Pawn[] }[] = [];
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
  const parse = (details: string) => JSON.parse(details) as PotatoCannonDetails;

  test("calculates the same yard as the server", () => {
    const { game, messages } = record();
    const yard = new Yard(parse(messages[0]?.details ?? ""));
    yard.guessOnlyFor(-1);
    for (const { step, details } of messages) {
      yard.learn(parse(details));
      expect(yard.stateAt(step)).toEqual(game.yard.stateAt(step));
    }
    expect(game.rules.details.hits.length).toBeGreaterThan(2);
    expect(game.rules.details.knocks.length).toBeGreaterThan(0);
  });

  test.each([0, 1])("knows at once what happens to figure %i", (own) => {
    const { messages, steer } = record();
    const ahead = 8;
    const yard = new Yard(parse(messages[0]?.details ?? ""));
    yard.guessOnlyFor(own);
    let wrong = 0;
    for (const { step, details, pawns: known } of messages.slice(0, -ahead)) {
      yard.learn(parse(details));
      let pawns: Pawn[] = known;
      for (let next = step + 1; next <= step + ahead; next++) {
        const inputs = pawns.map((pawn, position) =>
          position === own ? steer(pawn, position, next) : idle,
        );
        pawns = yard.move(pawns, inputs, next);
      }
      const truth = messages[step + ahead - 1]?.pawns[own];
      const guess = pawns[own];
      if (!truth || !guess) throw new Error("Nobody is there");
      const isWrong = Math.hypot(truth.x - guess.x, truth.z - guess.z) > 0.6;
      if (isWrong) wrong++;
    }
    // Only bumping into others is something it cannot know.
    expect(wrong / messages.length).toBeLessThan(0.05);
  });
});

describe("what the page shows", () => {
  const behind = 10;

  /** A shot right at the first runner, or far away from everybody. */
  function shoot(isClose: boolean) {
    const { game, z } = startOpen(numbers.startX);
    // Nobody else is in the way.
    const farAway = z > 0 ? -2.6 : 2.6;
    for (const other of [1, 2, 3]) game.place(other, numbers.startX, farAway);
    if (isClose) game.place(1, numbers.startX, z);
    game.play(45, aimAt(game.yard, numbers.startX, z));
    game.play(1, (_, position) => (position === 0 ? fire : idle));
    const launched = game.step + numbers.fuse;
    game.play(30);
    const { pawns } = game;
    const show = (step: number, own: number) =>
      showYard(game.yard, { step, seenStep: step - behind, pawns }, own)
        .potatoes[0];
    return { game, launched, show };
  }

  test("a potato hits the own figure in the present", () => {
    const { game, launched, show } = shoot(true);
    // It leaves the barrel in the past, where the gunner is.
    expect(show(launched + behind - 1, 1)).toBeUndefined();
    expect(show(launched + behind, 1)?.age).toBeCloseTo(0, 0);
    // Both clocks meet where the pawn stands.
    const { x } = game.pawns[1] as Pawn;
    let near = launched;
    const find = () => game.yard.stateAt(near).potatoes[0];
    while ((find()?.x ?? x) > x + bodyRadius) near++;
    expect(Math.abs((show(near, 1)?.x ?? 0) - x)).toBeLessThan(1.6);
  });

  test("a potato for somebody else stays where they are shown", () => {
    const { game, launched, show } = shoot(false);
    const later = launched + 20;
    const real = game.yard.stateAt(later - behind).potatoes[0];
    const [mine, others] = [show(later, 1)?.x ?? 0, real?.x ?? 0];
    expect(Math.abs(mine - others)).toBeLessThan(0.8);
    expect(show(later, -1)?.x).toBeCloseTo(real?.x ?? 0, 1);
  });

  test("the own shot leaves at once and never jumps", () => {
    const { launched, show } = shoot(false);
    let before = show(launched, 0)?.x ?? 0;
    expect(before).toBeGreaterThan(numbers.wallX - 1);
    for (let step = launched + 1; step < launched + 25; step++) {
      const x = show(step, 0)?.x ?? 0;
      expect(before - x).toBeGreaterThan(0.1);
      expect(before - x).toBeLessThan(0.8);
      before = x;
    }
  });

  test("the crate breaks when the potato arrives on this page", () => {
    const game = start();
    const cover = game.yard.covers.findIndex(({ column }) => column === 2);
    const { x, z } = game.yard.covers[cover] ?? { x: 0, z: 0 };
    game.play(45, aimAt(game.yard, x, z));
    game.play(1, (_, position) => (position === 0 ? fire : idle));
    game.play(40);
    const impact = game.state.impacts[0];
    if (!impact) throw new Error("Nothing was hit");
    const { pawns } = game;
    const show = (step: number) =>
      showYard(game.yard, { step, seenStep: step - behind, pawns }, -1);
    const before = show(impact.step + behind - 1);
    expect(before.crates[cover]).toBe(2);
    expect(before.potatoes).toHaveLength(1);
    const after = show(impact.step + behind);
    expect(after.crates[cover]).toBe(1);
    expect(after.potatoes).toHaveLength(0);
    expect(after.impacts).toMatchObject([{ cover, age: 0 }]);
  });

  test("the line ends at the first cover, and the fuse burns down", () => {
    const { yard, pawns, play } = start();
    const cover = yard.covers.find(({ column }) => column === 2);
    if (!cover) throw new Error("There is no cover");
    const pivot = yard.pivotOf(0);
    const [wayX, wayZ] = [cover.x - pivot.x, cover.z - pivot.z];
    const distance = Math.hypot(wayX, wayZ);
    const gunner = {
      ...(pawns[0] as Pawn),
      facingX: wayX / distance,
      facingZ: wayZ / distance,
    };
    const crates = yard.covers.map(() => 2);
    expect(findAimLength(yard, gunner, 0, crates)).toBeLessThan(distance);
    const nothing = yard.covers.map(() => 0);
    expect(findAimLength(yard, gunner, 0, nothing)).toBeGreaterThan(distance);
    expect(findFuse(yard, gunner)).toBeUndefined();
    const burning = { ...gunner, shoveCoolDownSteps: yard.reload };
    expect(findFuse(yard, burning)).toBe(1);
    play(1);
  });
});

test("the page tells every hit and every stone once", () => {
  const { rules, steer, length } = potatoCannonDemo.start(4, 1);
  const { yard } = rules as ReturnType<typeof createPotatoCannonRules>;
  const report = createReporter(yard, () => 1);
  const told: string[] = [];
  let { pawns } = rules;
  let before = { step: 0, seenStep: 0, pawns };
  for (let step = 1; step <= length; step++) {
    pawns = rules.step(pawns, steer(pawns, step), step);
    const now = { step, seenStep: Math.max(0, step - 9), pawns };
    const usual = { phase: "PLAYING", startsIn: 0, winners: [] } as const;
    const moment: Moment = { ...usual, ...now };
    const last: Moment = { ...usual, ...before };
    told.push(...report(moment, last).map(({ kind }) => kind));
    before = now;
  }
  expect(told).toEqual(["HIT", "BRING"]);
});
