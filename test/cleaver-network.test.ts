import { expect, test } from "vitest";
import { cleaver as look } from "../src/client/minigames/cleaver/cleaver.ts";
import { cleaver } from "../src/server/minigames/cleaver.ts";
import {
  cleaver as numbers,
  isSliced,
  readState,
} from "../src/shared/minigames/cleaver.ts";
import { idle, type Pawn } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { badConnection, World } from "./network.ts";

interface Glimpse {
  readonly me: Pawn;
  readonly leader: Pawn;
}

test("with 100 ms delay, whoever is sliced has seen it coming", () => {
  let hits = 0;
  let fairHits = 0;
  const warnings: number[] = [];
  for (const seed of [1, 2, 3, 4, 5]) {
    const { rules, createBot } = cleaver.create({
      figureCount: 4,
      random: createRandom(seed),
    });
    const rounds = rules.pawns.map(() => look.start(rules.details, 4));
    const bots = rules.pawns.map((_, position) =>
      createBot({
        position,
        strength: "AVERAGE",
        random: createRandom(10 * seed + position),
      }),
    );
    /** What every page showed in every step. */
    const seen = rules.pawns.map(() => new Map<number, Glimpse>());
    const slices: { runner: number; step: number }[] = [];
    const world: World = new World({
      starts: rules.pawns,
      arena: {
        server(pawns, inputs, step) {
          const moved = rules.step(pawns, inputs, step);
          moved.forEach((pawn, runner) => {
            const wasWhole = !isSliced(pawns[runner] as Pawn);
            if (isSliced(pawn) && wasWhole) slices.push({ runner, step });
          });
          return moved;
        },
        page: (player) => rounds[player]?.move ?? ((pawns) => [...pawns]),
      },
      conditions: badConnection,
      guessInput: rounds[0]?.guessInput,
      seed,
      readInput: (player) => {
        const shown = world.shownBy(player);
        const step = world.pages[player]?.mirror.visibleSteps.own ?? 0;
        if (shown.length === 0) return idle;
        return bots[player]?.(shown, Math.round(step)) ?? idle;
      },
    });
    world.onFrame = (player) => {
      const shown = world.shownBy(player);
      const [leader, me] = [shown[0], shown[player]];
      const step = world.pages[player]?.mirror.visibleSteps.own ?? 0;
      if (leader && me) seen[player]?.set(Math.round(step), { me, leader });
    };
    while (world.now < 34_000 && !rules.isOver) {
      world.run(50);
      for (const round of rounds) round.update(rules.details);
    }
    for (const { runner, step } of slices) {
      const glimpse = seen[runner]?.get(step) ?? seen[runner]?.get(step - 1);
      if (!glimpse) continue;
      hits++;
      const { me, leader } = glimpse;
      const beside = Math.abs(me.x - leader.x) - numbers.blade.halfWidth;
      const before = Math.abs(me.z - leader.z) - numbers.blade.halfDepth;
      if (Math.max(beside, before) < 0.7) fairHits++;
      const announced = Array.from({ length: 20 }, (_, ago) => {
        const earlier = seen[runner]?.get(step - ago)?.leader;
        const state = earlier && readState(earlier);
        return state !== undefined && state !== "HANGING" && state !== "RISING";
      });
      warnings.push(announced.filter(Boolean).length);
    }
  }
  expect(hits).toBeGreaterThan(15);
  expect(fairHits / hits).toBeGreaterThan(0.8);
  // A quarter of a second is enough to jump aside, and most have more.
  const sorted = warnings.toSorted((one, other) => one - other);
  expect(sorted[Math.floor(sorted.length / 2)]).toBeGreaterThanOrEqual(8);
});
