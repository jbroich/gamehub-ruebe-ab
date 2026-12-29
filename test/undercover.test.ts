import { describe, expect, test } from "vitest";
import { createContestStarter } from "../src/server/minigames/starter.ts";
import { undercover as server } from "../src/server/minigames/undercover.ts";
import { packPawn } from "../src/shared/messages.ts";
import {
  countBodies,
  createHiddenPawn,
  createUndercoverMove,
  createUndercoverRules,
  undercover,
  type UndercoverDetails,
  type UndercoverPlan,
  type UndercoverRules,
} from "../src/shared/minigames/undercover.ts";
import { idle, type Input, type Pawn } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { badConnection, createWanderers, World } from "./network.ts";

const range = (count: number) =>
  Array.from({ length: count }, (_, index) => index);

/** What a player does, by the body they are in and not by who they are. */
type Steer = (position: number, step: number, body: number) => Partial<Input>;
const nothing: Steer = () => idle;

function start(
  options: { figureCount?: number; seed?: number; plan?: UndercoverPlan } = {},
) {
  const { figureCount = 3, seed = 1, plan } = options;
  const rules = createUndercoverRules(
    { figureCount, random: createRandom(seed * 7919) },
    plan,
  );
  let { pawns } = rules;
  let step = 0;
  const bodyOf = (position: number) => rules.privateDetailsFor(position).body;
  return {
    rules,
    bodyOf,
    now: () => step,
    pawns: () => pawns,
    crowd: () => pawns.slice(figureCount),
    pass(count: number, steer: Steer = nothing) {
      for (; count > 0; count--) {
        step++;
        const inputs = range(figureCount).map((position) => ({
          ...idle,
          ...steer(position, step, bodyOf(position)),
        }));
        pawns = rules.step(pawns, inputs, step);
      }
    },
    /** Everything that every page gets, exactly as it is sent. */
    readPublic: () =>
      JSON.stringify([rules.details, pawns.map((pawn) => packPawn(pawn))]),
  };
}

/** Two players next to each other, everybody else far away and quiet. */
const pair: UndercoverPlan = {
  isQuiet: true,
  bodies: [0, 1, 2],
  places: [
    { x: -1, z: 2.6 },
    { x: 0.2, z: 2.6 },
    { x: 6, z: 3 },
    { x: 6, z: 1.6 },
    ...range(12).map((at) => ({ x: at - 6.2, z: -3.2 })),
  ],
  looks: [],
};
const hit: Partial<Input> = { jump: true };

describe("a blow", () => {
  test("on a player brings a point, and shows who that was", () => {
    const game = start({ plan: pair });
    game.pass(undercover.peace);
    game.pass(1, (position) => (position === 0 ? hit : {}));
    const step = game.now();
    const { blows, scores, unmasked } = game.rules.details;
    expect(blows).toEqual([{ step, by: 0, body: 1, victim: 1 }]);
    expect(scores).toEqual([1, 0, 0]);
    expect(unmasked).toEqual([
      { position: 1, body: 1, from: step, until: step + undercover.unmasked },
    ]);
    // There they are, and only they.
    const [me, found] = game.pawns() as [Pawn, Pawn];
    expect(found).toMatchObject({ x: game.crowd()[1]?.x, z: 2.6 });
    expect(me).toEqual(createHiddenPawn(0));
  });

  test("on an ordinary potato costs one, and the own mask", () => {
    const game = start({ plan: { ...pair, bodies: [0, 5, 2] } });
    game.pass(undercover.peace);
    game.pass(1, (position) => (position === 0 ? hit : {}));
    const { blows, scores, unmasked } = game.rules.details;
    expect(blows).toEqual([{ step: game.now(), by: 0, body: 1 }]);
    expect(scores).toEqual([-1, 0, 0]);
    expect(unmasked).toMatchObject([{ position: 0, body: 0 }]);
    // Both of them have something else to do for a while.
    const before = game.crowd().slice(0, 2);
    game.pass(20, (position) => (position === 0 ? { x: 1, jump: true } : {}));
    expect(game.crowd().slice(0, 2)).toEqual(before);
    expect(game.rules.details.blows).toHaveLength(1);
  });

  test("needs a new press, somebody in reach, and peace to be over", () => {
    const game = start({ plan: pair });
    const strikes: Steer = (position) => (position === 0 ? hit : {});
    game.pass(undercover.peace + 30, strikes);
    expect(game.rules.details.blows).toEqual([]);
    game.pass(1);
    game.pass(1, (position) => (position === 2 ? { shove: true } : {}));
    expect(game.rules.details.blows).toMatchObject([{ by: 2 }]);
    game.pass(1, strikes);
    expect(game.rules.details.blows).toHaveLength(2);
  });

  test("of both at the same time hits both, whoever comes first", () => {
    const game = start({ plan: pair });
    game.pass(undercover.peace);
    game.pass(1, (position) => (position < 2 ? hit : {}));
    expect(game.rules.details.scores).toEqual([1, 1, 0]);
    expect(game.rules.details.unmasked).toHaveLength(2);
  });
});

test("whoever was found dives in again somewhere else", () => {
  for (const seed of range(12)) {
    const game = start({ seed, plan: pair });
    game.pass(undercover.peace);
    game.pass(1, (position) => (position === 0 ? hit : {}));
    game.pass(undercover.unmasked - 1);
    expect(game.bodyOf(1)).toBe(1);
    game.pass(1);
    const body = game.bodyOf(1);
    expect([0, 1, 2]).not.toContain(body);
    expect(game.rules.details.unmasked).toEqual([]);
    const [old, now] = [game.crowd()[1], game.crowd()[body]] as [Pawn, Pawn];
    const way = Math.abs(old.x - now.x) + Math.abs(old.z - now.z);
    expect(way).toBeGreaterThanOrEqual(undercover.dive);
  }
});

test("the end shows who was who, and the points decide", () => {
  const game = start({ plan: pair });
  game.pass(undercover.peace);
  game.pass(1, (position) => (position === 0 ? hit : {}));
  game.pass(undercover.duration - game.now());
  const bodies = game.rules.details.unmasked.map(({ body }) => body);
  expect(bodies.toSorted()).toEqual(range(3).map(game.bodyOf).toSorted());
  expect(game.rules.isOver).toBe(false);
  game.pass(undercover.farewell);
  expect(game.rules.isOver).toBe(true);
  expect(game.rules.rank()).toEqual([[0], [1, 2]]);
});

describe("nobody finds out", () => {
  /** Walks around like a person, never close enough to be hit. */
  const wander: Steer = (_, step, body) => ({
    x: [-1, 0, 1, 0][Math.floor((step + 13 * body) / 17) % 4] ?? 0,
    z: [0, 1, 0, -1][Math.floor((step + 7 * body) / 23) % 4] ?? 0,
  });
  const order = [2, 0, 1];
  const bodies = [3, 7, 11];

  test("who is in which body, not from a single number in a whole game", () => {
    for (const seed of range(6)) {
      const one = start({ seed, plan: { bodies } });
      const other = start({
        seed,
        plan: { bodies: order.map((at) => bodies[at] ?? 0) },
      });
      for (let step = 1; step < undercover.duration; step++) {
        one.pass(1, wander);
        other.pass(1, wander);
        expect(other.readPublic()).toBe(one.readPublic());
      }
      expect(other.bodyOf(1)).toBe(one.bodyOf(0));
      // In the end, everybody may know, so the test would have noticed it.
      one.pass(1);
      other.pass(1);
      expect(other.readPublic()).not.toBe(one.readPublic());
    }
  }, 30_000);

  test("whether anybody is in a body at all, before they press a key", () => {
    const one = start({ plan: { bodies: [0, 1, 2] } });
    const other = start({ plan: { bodies: [9, 14, 5] } });
    for (let step = 1; step < undercover.duration; step++) {
      one.pass(1);
      other.pass(1);
      expect(other.readPublic()).toBe(one.readPublic());
    }
  });

  test("who has got which body after a dive", () => {
    /** The first blow, and then nobody touches a key. */
    const play = (seed: number) => {
      const game = start({ seed, plan: pair });
      game.pass(undercover.peace);
      game.pass(1, (position) => (position === 0 ? hit : {}));
      game.pass(undercover.unmasked + 200);
      return game;
    };
    const games = range(8).map(play);
    expect(new Set(games.map((game) => game.bodyOf(1))).size).toBeGreaterThan(
      3,
    );
    // The seed only decides where they dive, so all else has to be equal.
    const [first, ...others] = games.map((game) => game.readPublic());
    for (const other of others) expect(other).toBe(first);
  });

  test("that somebody has struck at nothing, or how they press a key", () => {
    const plan = { ...pair, bodies: [2, 4, 9] };
    const one = start({ plan });
    const other = start({ plan });
    const far: Steer = (position, step) =>
      position === 0 ? { z: step % 40 < 12 ? 1 : 0 } : {};
    // Straight into the wall, with everything a keyboard has on top.
    for (let step = 1; step <= 300; step++) {
      one.pass(1, far);
      other.pass(1, (position, now, body) => {
        const { z = 0 } = far(position, now, body);
        const isNear = one.crowd().some((pawn, index) => {
          const me = one.crowd()[one.bodyOf(0)] as Pawn;
          const distance = Math.hypot(pawn.x - me.x, pawn.z - me.z);
          return index !== one.bodyOf(0) && distance < undercover.reach + 0.3;
        });
        const strikes = !isNear && now % 5 < 2;
        return position === 0
          ? { z: 0.7 * z, x: 0.2, jump: strikes, shove: strikes }
          : {};
      });
      expect(other.readPublic()).toBe(one.readPublic());
    }
  });

  test("anything from how a body looks as data", () => {
    const game = start({ seed: 3, figureCount: 6 });
    const speeds = new Map<boolean, Set<string>>();
    for (let step = 1; step < 700; step++) {
      game.pass(1, (position, now, body) => ({
        ...wander(position, now, body),
        ...(position === 5 && now % 90 === 0 && hit),
      }));
      const { details } = game.rules;
      expect(Object.keys(details).toSorted()).toEqual([
        "blows",
        "figureCount",
        "looks",
        "scores",
        "unmasked",
      ]);
      const players = range(6).map(game.bodyOf);
      const crowd = game.crowd();
      expect(crowd).toHaveLength(countBodies(6));
      crowd.forEach((pawn, body) => {
        // Nothing but where they are, how fast they walk, and where they look.
        expect(packPawn(pawn)).toHaveLength(10);
        const { y, velocityY, staggerSteps, shoveCoolDownSteps } = pawn;
        expect([y, velocityY, staggerSteps, shoveCoolDownSteps]).toEqual([
          0, 0, 0, 0,
        ]);
        const isPlayer = players.includes(body);
        const known = speeds.get(isPlayer) ?? new Set();
        known.add(`${pawn.facingX} ${pawn.facingZ}`);
        speeds.set(isPlayer, known);
      });
      game
        .pawns()
        .slice(0, 6)
        .forEach((pawn, position) => {
          const isShown = details.unmasked.some(
            (one) => one.position === position,
          );
          if (!isShown) expect(pawn).toEqual(createHiddenPawn(position));
        });
      for (const { position, body } of details.unmasked) {
        expect(game.bodyOf(position)).toBe(body);
      }
    }
    // Four keys lead into eight directions, for both of them.
    const [players, others] = [speeds.get(true), speeds.get(false)];
    for (const direction of players ?? []) {
      expect(others).toContain(direction);
    }
  });

  test("where everybody is, from what the server sends to a page", () => {
    let now = 0;
    const figures = [4, 2, 0, 5];
    const contest = createContestStarter({ games: [server] })({
      request: { kind: "MINIGAME", figures },
      contestants: figures.map((figure) => ({ figure, playerId: undefined })),
      random: createRandom(5),
      now,
    });
    while (contest.view.phase !== "PLAYING") contest.advance((now += 100));
    const secrets = figures.map((figure) =>
      contest.privateDetailsFor?.(figure),
    );
    const keys = ["body", "since", "isIdle"];
    for (const secret of secrets) {
      expect(Object.keys(secret as object)).toEqual(keys);
    }
    expect(new Set(secrets.map((one) => JSON.stringify(one))).size).toBe(4);
    expect(contest.privateDetailsFor?.(1)).toBeUndefined();
    const view = JSON.stringify(contest.view);
    expect(view).not.toContain("isIdle");
    const { unmasked, blows } = contest.view.details as UndercoverDetails;
    expect([unmasked, blows]).toEqual([[], []]);
  });
});

describe("the page of a player", () => {
  /** What the page calculates for the next step, before the server does. */
  function predict(game: ReturnType<typeof start>, own: number, input: Input) {
    const { rules } = game;
    const move = createUndercoverMove(
      () => own,
      () => rules.details,
      () => rules.privateDetailsFor(own),
    );
    const inputs = range(3).map((position) =>
      position === own ? input : idle,
    );
    return move(game.pawns(), inputs, game.now() + 1).slice(3);
  }

  test("moves the own body at once, and exactly like the server", () => {
    const game = start({ seed: 4, plan: { ...pair, bodies: [0, 5, 2] } });
    const way: Input = { ...idle, x: 1, z: 1 };
    for (let step = 1; step < 60; step++) {
      const input = step % 30 < 18 ? way : idle;
      const guess = predict(game, 0, input);
      game.pass(1, (position) => (position === 0 ? input : {}));
      expect(guess[0]).toEqual(game.crowd()[0]);
    }
  });

  test("lets it walk on by itself until the first key", () => {
    const game = start({ seed: 2 });
    let known = 0;
    for (let step = 1; step < 120; step++) {
      const guess = predict(game, 0, idle);
      game.pass(1);
      const [mine, real] = [guess, game.crowd()].map(
        (crowd) => crowd[game.bodyOf(0)] as Pawn,
      );
      if (Math.hypot((mine?.x ?? 0) - (real?.x ?? 0), 0) < 0.03) known++;
    }
    expect(known).toBeGreaterThan(100);
    expect(game.rules.privateDetailsFor(0).isIdle).toBe(true);
  });
});

test("with a slow connection, the own body walks as evenly as the others", () => {
  const { rules } = start({ seed: 5, plan: { bodies: [4, 9, 13] } });
  const pageOf = (own: number) =>
    createUndercoverMove(
      () => own,
      () => rules.details,
      () => (own < 3 ? rules.privateDetailsFor(own) : undefined),
    );
  const world = new World({
    // Only the first ones are players, the rest is the crowd.
    starts: rules.pawns,
    arena: { server: rules.step, page: pageOf },
    conditions: badConnection,
    guessInput: () => idle,
    seed: 3,
  });
  const wander = createWanderers(8);
  world.readInput = (player, now) =>
    player < 3 ? { ...wander(player, now), jump: false } : idle;
  const jumps: number[] = [];
  let before: Pawn | undefined;
  world.run(2500);
  world.onFrame = (player) => {
    if (player !== 0) return;
    const now = world.shownBy(0)[3 + rules.privateDetailsFor(0).body];
    if (now && before) {
      jumps.push(Math.hypot(now.x - before.x, now.z - before.z));
    }
    before = now;
  };
  world.run(6000);
  const usual = undercover.pace / 60;
  expect(Math.max(...jumps)).toBeLessThan(3 * usual);
  // And it is not only standing around.
  expect(jumps.filter((meters) => meters > 0.6 * usual).length).toBeGreaterThan(
    jumps.length / 3,
  );
}, 30_000);

describe("the crowd", () => {
  test.each([2, 3, 4, 5, 6])("has room for %i players", (figureCount) => {
    const { rules }: { rules: UndercoverRules } = start({ figureCount });
    const crowd = rules.pawns.slice(figureCount);
    expect(crowd).toHaveLength(countBodies(figureCount));
    const players = range(figureCount).map(
      (position) => rules.privateDetailsFor(position).body,
    );
    expect(new Set(players).size).toBe(figureCount);
    crowd.forEach((one, index) => {
      expect(one.facingX * one.facingX + one.facingZ * one.facingZ).toBe(1);
      crowd.slice(index + 1).forEach((other) => {
        const distance = Math.hypot(one.x - other.x, one.z - other.z);
        expect(distance).toBeGreaterThan(0.99);
      });
    });
  });

  test("walks and rests, and stands still while somebody looks", () => {
    const game = start({ seed: 9, figureCount: 4 });
    const shares: number[] = [];
    const watched: number[] = [];
    for (let step = 1; step < undercover.duration; step++) {
      game.pass(1);
      const { looks } = game.rules.details;
      const look = looks.at(-1);
      const crowd = game.crowd();
      const walking = crowd.filter(
        ({ velocityX, velocityZ }) => Math.hypot(velocityX, velocityZ) > 1.2,
      );
      const share = walking.length / crowd.length;
      const isWatched = look && step > look.from + 25 && step < look.until - 1;
      if (isWatched) watched.push(share);
      else if (!look || step > look.until + 30) shares.push(share);
    }
    const averageOf = (all: readonly number[]) =>
      all.reduce((sum, one) => sum + one, 0) / all.length;
    // Whoever only stands around stands out, and so does whoever never stops.
    expect(averageOf(shares)).toBeGreaterThan(0.35);
    expect(averageOf(shares)).toBeLessThan(0.75);
    expect(averageOf(watched)).toBeLessThan(0.02);
    expect(game.rules.details.looks.length).toBeGreaterThanOrEqual(4);
  });

  test("does not end up in a heap", () => {
    const game = start({ seed: 6, figureCount: 6 });
    let closest = 0;
    let samples = 0;
    for (let step = 30; step < undercover.duration; step += 30) {
      game.pass(30);
      for (const one of game.crowd()) {
        const near = game
          .crowd()
          .filter((other) => Math.hypot(one.x - other.x, one.z - other.z) < 2);
        closest += near.length - 1;
        samples++;
      }
    }
    expect(closest / samples).toBeLessThan(4);
  });
});
