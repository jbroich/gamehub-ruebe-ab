import { expect, test } from "vitest";
import { palletSumo } from "../src/server/minigames/pallet-sumo.ts";
import type { Autopilot } from "../src/server/room.ts";
import type { PalletSumoDetails } from "../src/shared/minigames/pallet-sumo.ts";
import { hasFallen, idle, type Pawn } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { comparePair, playDuel, range, sleep } from "./duel.ts";

/** Whole duels take a while on a busy computer. */
test("equal bots win equally often on both sides, after about half a minute", () => {
  for (const strength of ["WEAK", "AVERAGE", "STRONG"] as const) {
    const pair = comparePair(palletSumo, 400, [strength, strength]);
    expect(pair.winShare, strength).toBeGreaterThan(0.42);
    expect(pair.winShare, strength).toBeLessThan(0.58);
    expect(pair.drawCount).toBe(0);
    expect(pair.averageSeconds).toBeGreaterThan(25);
    expect(pair.averageSeconds).toBeLessThan(35);
    // Nobody waits for ages, and nobody only gets to see the explanation.
    expect(pair.shortestSeconds).toBeGreaterThan(10);
    expect(pair.longestSeconds).toBeLessThan(56);
  }
});

test("a stronger bot wins more often, but not always", () => {
  for (const pair of [
    ["STRONG", "AVERAGE"],
    ["AVERAGE", "WEAK"],
  ] as const) {
    const { winShare } = comparePair(palletSumo, 400, pair);
    expect(winShare).toBeGreaterThan(0.52);
    expect(winShare).toBeLessThan(0.8);
  }
  const { winShare } = comparePair(palletSumo, 400, ["STRONG", "WEAK"]);
  expect(winShare).toBeGreaterThan(0.58);
});

test("whoever just stands there loses to every bot", () => {
  const { winShare } = comparePair(palletSumo, 60, [sleep, "WEAK"]);
  expect(winShare).toBeLessThan(0.1);
});

/**
 * Somebody who does not think much: sees everything a third of a second
 * late, runs straight at the other one and shoves soon after that.
 */
function createCharger(): Autopilot {
  const random = createRandom(5);
  const memory: (readonly Pawn[])[] = [];
  return (pawns) => {
    memory.push(pawns);
    if (memory.length > 11) memory.shift();
    const [me] = pawns;
    const rival = memory[0]?.[1];
    if (!me || !rival || hasFallen(rival) || hasFallen(me)) return idle;
    const [x, z] = [rival.x - me.x, rival.z - me.z];
    const distance = Math.hypot(x, z);
    const shove = distance < 1.65 && random() < 0.12;
    const turnTo = (way: number) => (Math.abs(way) < 0.2 ? 0 : Math.sign(way));
    return { ...idle, x: turnTo(x), z: turnTo(z), shove };
  };
}

test("whoever only charges at a bot and shoves has a fair chance", () => {
  const fighters = [createCharger(), "AVERAGE"] as const;
  const { winShare, averageSeconds } = comparePair(palletSumo, 300, fighters);
  expect(winShare).toBeGreaterThan(0.3);
  expect(winShare).toBeLessThan(0.75);
  expect(averageSeconds).toBeGreaterThan(22);
});

test("whoever is behind still wins often enough", () => {
  const comebacks = range(150).filter((seed) => {
    const duel = playDuel(palletSumo, seed + 1, ["AVERAGE", "AVERAGE"]);
    const { falls } = duel.details as PalletSumoDetails;
    return falls[0]?.loser === duel.winner;
  });
  expect(comebacks.length).toBeGreaterThan(150 * 0.2);
});
