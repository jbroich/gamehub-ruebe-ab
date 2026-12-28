import { describe, expect, test, vi } from "vitest";
import { minigames as looks } from "../src/client/minigames/list.ts";
import type { MinigameRound } from "../src/client/minigames/minigame.ts";
import { forklift } from "../src/server/minigames/forklift.ts";
import { getaway } from "../src/server/minigames/getaway.ts";
import type { Minigame } from "../src/server/minigames/minigame.ts";
import { smugglerBoat } from "../src/server/minigames/smuggler-boat.ts";
import { idle, type Pawn } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { badConnection, World, type Conditions } from "./network.ts";

vi.setConfig({ testTimeout: 30_000 });

const usualConnection: Conditions = {
  delayMs: 30,
  jitterMs: 10,
  slowShare: 0,
  slowMs: 0,
};

/**
 * Four bots play over the network. Each of them only sees what its page shows,
 * so they are as late as people.
 */
function openGame(game: Minigame, conditions: Conditions) {
  const { rules, createBot } = game.create({
    figureCount: 4,
    random: createRandom(3),
  });
  const createRound = (): MinigameRound => {
    const round = looks[game.id]?.start(rules.details, 4);
    if (!round) throw new Error(`Nobody can see ${game.id}`);
    return round;
  };
  const rounds = rules.pawns.map(createRound);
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
      page: (player) => (rounds[player] ?? createRound()).move,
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
  const showTo = (player: number): readonly Pawn[] => {
    const shown = world.shownBy(player);
    return rounds[player]?.arrange?.(shown) ?? shown;
  };
  return { world, showTo };
}

/** The largest changes of all vehicles from one frame to the next. */
function watch(game: Minigame, conditions: Conditions) {
  const { world, showTo } = openGame(game, conditions);
  world.run(2500);
  const largest = { way: 0, jolt: 0 };
  const places = new Map<string, readonly [number, number]>();
  const speeds = new Map<string, readonly [number, number]>();
  world.onFrame = (player) => {
    const shown = showTo(player);
    for (const [position, pawn] of shown.entries()) {
      const key = `${player} ${position}`;
      const place = places.get(key);
      const speed = speeds.get(key);
      places.set(key, [pawn.x, pawn.z]);
      if (!place) continue;
      const now = [pawn.x - place[0], pawn.z - place[1]] as const;
      largest.way = Math.max(largest.way, Math.hypot(...now));
      speeds.set(key, now);
      if (!speed) continue;
      const jolt = Math.hypot(now[0] - speed[0], now[1] - speed[1]);
      largest.jolt = Math.max(largest.jolt, jolt);
    }
  };
  world.run(14_000);
  return largest;
}

/**
 * How fast everybody is, and the largest jolt with a bad connection. Forklifts
 * push against each other all the time, and a page learns late who pushed whom.
 * So the one of the others may twitch there, for a frame or two.
 */
const games = [
  { game: forklift, topSpeed: 5.6, lateJolt: 0.28 },
  { game: smugglerBoat, topSpeed: 7, lateJolt: 0.2 },
  { game: getaway, topSpeed: 16.5, lateJolt: 0.25 },
];

describe.each(games)("$game.id", ({ game, topSpeed, lateJolt }) => {
  const usualWay = topSpeed / 60;

  test("nothing jumps for anybody on board", () => {
    const { way, jolt } = watch(game, usualConnection);
    // Whoever is rammed is a bit faster than everybody is by themselves.
    expect(way).toBeLessThan(usualWay * 1.7);
    expect(jolt).toBeLessThan(Math.max(0.11, usualWay * 0.6));
  });

  test("not even with 100 ms delay and late messages", () => {
    const { way, jolt } = watch(game, badConnection);
    expect(way).toBeLessThan(usualWay * 3.2);
    expect(jolt).toBeLessThan(lateJolt);
  });
});
