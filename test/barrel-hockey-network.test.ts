import { describe, expect, test } from "vitest";
import { barrelHockey as look } from "../src/client/minigames/barrel-hockey/barrel-hockey.ts";
import { barrelHockey } from "../src/server/minigames/barrel-hockey.ts";
import {
  barrelHockey as numbers,
  createBarrelHockeyRules,
  readBarrel,
} from "../src/shared/minigames/barrel-hockey.ts";
import { idle, type Pawn } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { badConnection, World, type Conditions } from "./network.ts";

const usualConnection: Conditions = {
  delayMs: 30,
  jitterMs: 10,
  slowShare: 0,
  slowMs: 0,
};

/** Four bots who only see what their pages show, so they are as late as people. */
function openGame(conditions: Conditions): World {
  const { rules, createBot } = barrelHockey.create({
    figureCount: 4,
    random: createRandom(3),
  });
  const rounds = rules.pawns.map(() => look.start(rules.details, 4));
  const bots = rules.pawns.map((_, position) =>
    createBot({
      position,
      strength: "STRONG",
      random: createRandom(position),
    }),
  );
  const world: World = new World({
    starts: rules.pawns,
    arena: {
      server: rules.step,
      page: (player) => rounds[player]?.move ?? ((pawns) => [...pawns]),
    },
    conditions,
    guessInput: rounds[0]?.guessInput,
    readInput: (player) => {
      const shown = world.shownBy(player);
      const step = world.pages[player]?.mirror.visibleSteps.own ?? 0;
      if (shown.length === 0) return idle;
      return bots[player]?.(shown, Math.round(step)) ?? idle;
    },
  });
  return world;
}

/** How far the barrel moves on any page from one frame to the next. */
function watchBarrel(conditions: Conditions) {
  const world = openGame(conditions);
  world.run(2500);
  const ways: number[] = [];
  const before = new Map<number, ReturnType<typeof readBarrel>>();
  world.onFrame = (player) => {
    const barrel = readBarrel(world.shownBy(player));
    const last = before.get(player);
    before.set(player, barrel);
    // A new one comes from above, which is no jump.
    if (!last || last.number !== barrel.number) return;
    if (barrel.y > 0.5 || barrel.restSteps > 0) return;
    ways.push(Math.hypot(barrel.x - last.x, barrel.z - last.z));
  };
  world.run(14_000);
  return ways.toSorted((one, other) => one - other);
}

describe("over the network, the barrel glides to where it really is", () => {
  /** Nothing on the ice is any faster than a barrel after a shove. */
  const fastestWay = numbers.kickSpeed / 60;

  test("with a usual connection", () => {
    const ways = watchBarrel(usualConnection);
    expect(ways.length).toBeGreaterThan(1000);
    expect(ways.at(-1)).toBeLessThan(fastestWay * 1.8);
  });

  test("with 100 ms delay and late messages", () => {
    const ways = watchBarrel(badConnection);
    expect(ways[Math.floor(ways.length * 0.99)]).toBeLessThan(fastestWay * 1.8);
    // Less than half of its own length, however much a page did not know.
    expect(ways.at(-1)).toBeLessThan(0.45);
  });
});

test("whoever shoves a fast barrel a bit too late still hits it", () => {
  const rules = createBarrelHockeyRules({
    figureCount: 4,
    random: createRandom(1),
  });
  const shoveAt = (x: number, velocityX: number) => {
    const [first, ...others] = rules.pawns as [Pawn, ...Pawn[]];
    const barrel = [x, 0, 0, velocityX, 0, 0, 0, 0, 0];
    const kicker: Pawn = {
      ...first,
      x: 0,
      z: 0,
      facingX: 1,
      facingZ: 0,
      ride: { gauges: barrel, marks: [4, 0, 0, -1] },
    };
    const inputs = [{ ...idle, shove: true }];
    return readBarrel(rules.rink.move([kicker, ...others], inputs, 1));
  };
  // On a slow page, it is still where it was a moment ago.
  expect(shoveAt(2.4, 9).touchedBy).toBe(0);
  // But nobody reaches one that lies there quietly.
  expect(shoveAt(2.4, 0).touchedBy).toBe(-1);
  expect(shoveAt(4, 9).touchedBy).toBe(-1);
});
