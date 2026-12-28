import { describe, expect, test } from "vitest";
import { shoveLikePeople } from "../src/server/minigames/bot-shove.ts";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import {
  type Arena,
  createPawn,
  idle,
  type Input,
  movePawns,
  type Pawn,
  shoveCoolDown,
} from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

const plane: Arena = { halfWidth: 20, halfDepth: 20, edge: "WALL" };
/** Would shove all the time if nobody held it back. */
const angry = () => ({ ...idle, shove: true });

function createBot(strength: BotStrength, seed: number, position = 0) {
  return shoveLikePeople(angry, {
    position,
    strength,
    random: createRandom(seed),
  });
}

/** After how many steps a bot shoves somebody who appears in front of it. */
function measureReaction(strength: BotStrength, seed: number): number {
  const steer = createBot(strength, seed);
  const pawns = [createPawn(0, 0), createPawn(1.4, 0)];
  for (let step = 1; step < 60; step++) {
    if (steer(pawns, step).shove) return step - 1;
  }
  return Infinity;
}

const seeds = Array.from({ length: 200 }, (_, seed) => seed);

test("a bot needs a moment like everybody else, and sometimes longer", () => {
  const measured = (["WEAK", "AVERAGE", "STRONG"] as const).map((strength) =>
    seeds
      .map((seed) => measureReaction(strength, seed))
      .toSorted((one, other) => one - other),
  );
  const [weak, average, strong] = measured.map((steps) => ({
    first: steps[0] ?? 0,
    median: steps[100] ?? 0,
    last: steps.at(-1) ?? 0,
  }));
  // A third of a second is ten steps.
  expect(average?.first).toBe(9);
  expect(average?.median).toBeLessThanOrEqual(12);
  expect(average?.last).toBeGreaterThan(18);
  expect(strong?.median).toBeLessThan(average?.median ?? 0);
  expect(weak?.median).toBeGreaterThan(average?.median ?? 0);
});

test("a bot misses whoever runs away, and gives up on whoever is gone", () => {
  const outcomes = seeds.map((seed) => {
    const steer = createBot("AVERAGE", seed);
    // Away from it, but not all of them go straight on.
    const way: Input = { ...idle, x: 1, z: seed % 3 ? 0 : 1 };
    let pawns: Pawn[] = [createPawn(0, 0), createPawn(1.2, 0)];
    let hasShoved = false;
    for (let step = 1; step < 40; step++) {
      const wish = { ...steer(pawns, step), x: 1 };
      pawns = movePawns(pawns, [wish, way], plane);
      hasShoved ||= pawns[0]?.shoveCoolDownSteps === shoveCoolDown;
      if (pawns[1]?.shovedBy === 0) return "HIT";
    }
    return hasShoved ? "MISS" : "NOTHING";
  });
  expect(outcomes).toContain("HIT");
  expect(outcomes.filter((outcome) => outcome !== "HIT")).not.toEqual([]);
});

describe("whom a bot goes after", () => {
  /** Shows a bot one blow after the other, and then the one it stands next to. */
  function shareOfShoves(
    blows: readonly { by: number; victim: number }[],
    { target = 1, pawnCount = 4, pause = 1, wishes = angry } = {},
  ): number {
    const places = [
      createPawn(0, 0),
      createPawn(9, 0),
      createPawn(9, 9),
      createPawn(-9, 9),
    ].slice(0, pawnCount);
    const shoves = seeds.filter((seed) => {
      const steer = shoveLikePeople(wishes, {
        position: 0,
        strength: "AVERAGE",
        random: createRandom(seed),
      });
      let step = 0;
      for (const { by, victim } of blows) {
        step += 20;
        const hit = { staggerSteps: 14, stopSteps: 2, shovedBy: by };
        steer(
          places.map((pawn, at) =>
            at === victim ? { ...pawn, ...hit } : pawn,
          ),
          step,
        );
      }
      const close = places.map((pawn, at) =>
        at === target ? createPawn(1.4, 0) : pawn,
      );
      step += pause;
      return Array.from({ length: 40 }, (_, later) => step + later).some(
        (now) => steer(close, now).shove,
      );
    });
    return shoves.length / seeds.length;
  }

  test("not whoever was just shoved, most of the time", () => {
    const justShoved = shareOfShoves([{ by: 2, victim: 1 }]);
    expect(justShoved).toBeLessThan(0.3);
    expect(justShoved).toBeGreaterThan(0.03);
    // In a duel, there is nobody else.
    const duel = { pawnCount: 2 };
    expect(shareOfShoves([{ by: 0, victim: 1 }], duel)).toBe(1);
  });

  test("less often whoever does no harm, and rather whoever does", () => {
    const harmless = shareOfShoves([]);
    const rough = shareOfShoves([{ by: 1, victim: 2 }]);
    expect(harmless).toBeLessThan(0.7);
    expect(rough).toBe(1);
  });

  test("whoever shoves all the time, even if the bot has other plans", () => {
    const peaceful = { wishes: () => idle };
    const once = [{ by: 1, victim: 2 }];
    expect(shareOfShoves(once, peaceful)).toBe(0);
    const often = [...once, ...once, ...once, ...once, { by: 1, victim: 0 }];
    expect(shareOfShoves(often, peaceful)).toBeGreaterThan(0.9);
  });
});

test("whatever else the key does is up to the game", () => {
  const steer = createBot("AVERAGE", 1);
  const alone = [createPawn(0, 0), createPawn(5, 0)];
  expect(steer(alone, 1)).toEqual({ ...idle, shove: true });
});
