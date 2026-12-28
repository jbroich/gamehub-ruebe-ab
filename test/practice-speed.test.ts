import { expect, test, vi } from "vitest";
import { minigames as looks } from "../src/client/minigames/list.ts";
import { minigames } from "../src/server/minigames/list.ts";
import { idle, walkSpeed, type Input } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { World } from "./network.ts";

vi.setConfig({ testTimeout: 30_000 });

/** On the practice page, the server runs right next to the page. */
const noDelay = { delayMs: 0, jitterMs: 0, slowShare: 0, slowMs: 0 };

/** The own pawn with keys that change all the time, in meters per second. */
function findTopSpeed(id: string, own: number): number {
  const game = minigames.find((one) => one.id === id);
  const look = looks[id];
  if (!game || !look) throw new Error(`There is no ${id}`);
  const { rules, createBot } = game.create({
    figureCount: 4,
    random: createRandom(3),
  });
  const rounds = rules.pawns.map(() => look.start(rules.details, 4));
  const bots = rules.pawns.map((_, position) =>
    createBot({
      position,
      strength: "AVERAGE",
      random: createRandom(position),
    }),
  );
  const random = createRandom(9);
  let held: Input = idle;
  let heldUntil = 0;
  const world: World = new World({
    starts: rules.pawns,
    arena: {
      server: rules.step,
      page: (player) => rounds[player]?.move ?? rules.step,
    },
    conditions: noDelay,
    guessInput: rounds[0]?.guessInput,
    readInput: (player) => {
      const shown = world.shownBy(player);
      const { own: seen = 0 } = world.pages[player]?.mirror.visibleSteps ?? {};
      const step = Math.round(seen);
      if (shown.length === 0) return idle;
      if (player !== own) return bots[player]?.(shown, step) ?? idle;
      if (step >= heldUntil) {
        heldUntil = step + 6 + Math.floor(random() * 20);
        const x = Math.floor(random() * 3) - 1;
        const z = Math.floor(random() * 3) - 1;
        const length = Math.hypot(x, z) || 1;
        held = { ...idle, x: x / length, z: z / length };
      }
      return held;
    },
  });
  world.run(1500);
  let last: { x: number; z: number } | undefined;
  let topSpeed = 0;
  world.onFrame = (player) => {
    const pawn = world.shownBy(player)[own];
    if (player !== own || !pawn) return;
    if (last) {
      const way = Math.hypot(pawn.x - last.x, pawn.z - last.z);
      topSpeed = Math.max(topSpeed, way * 60);
    }
    last = pawn;
  };
  world.run(15_000);
  return topSpeed;
}

test.each([
  // Everybody is predicted, because of the light.
  { id: "floodlight", own: 2 },
  // Only the own pawn is predicted, as in most games.
  { id: "last-order", own: 1 },
])("nobody is faster than their legs in $id", ({ id, own }) => {
  expect(findTopSpeed(id, own)).toBeLessThan(walkSpeed * 1.25);
});
