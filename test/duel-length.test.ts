import { describe, expect, test } from "vitest";
import { minigames } from "../src/server/minigames/list.ts";
import type { Autopilot } from "../src/server/room.ts";
import { idle, type Input } from "../src/shared/movement.ts";
import { comparePair, playDuel, range, sleep } from "./duel.ts";

const duels = minigames.filter(({ kind }) => kind === "DUEL");

/** Its bots look further ahead, so that every duel takes much longer to play. */
const countOf = (id: string) => (id === "wobbly-stack" ? 24 : 150);

/** Every key that means something somewhere. */
const keys: Readonly<Record<string, Partial<Input>>> = {
  jump: { jump: true },
  shove: { shove: true },
  left: { x: -1 },
  right: { x: 1 },
};

/** Pressed for good, or as fast as somebody can. */
const hold =
  (input: Partial<Input>): Autopilot =>
  () => ({ ...idle, ...input });
const hammer =
  (input: Partial<Input>): Autopilot =>
  (_, step) =>
    step % 4 < 2 ? { ...idle, ...input } : idle;

test("there are six of them", () => {
  expect(duels).toHaveLength(6);
});

describe.each(duels)("$id", (duel) => {
  const count = countOf(duel.id);

  test("takes about half a minute, and somebody always wins", () => {
    const seconds = range(count)
      .map((seed) => playDuel(duel, seed + 1, ["AVERAGE", "AVERAGE"]))
      .map((played) => {
        expect(played.winner).toBeDefined();
        return played.seconds;
      })
      .sort((one, other) => one - other);
    const at = (share: number) => seconds[Math.floor(share * count)] ?? NaN;
    expect(at(0.5)).toBeGreaterThan(24);
    expect(at(0.5)).toBeLessThan(36);
    // Hardly any is over before it has begun, or never ends.
    expect(at(0.05)).toBeGreaterThan(14);
    expect(at(0.9)).toBeLessThan(47);
    expect(at(0)).toBeGreaterThan(11);
  }, 60_000);

  test("does not depend on the side", () => {
    const { winShare } = comparePair(duel, count, ["AVERAGE", "AVERAGE"]);
    // Three times the usual deviation of so few duels.
    const spread = 1.5 / Math.sqrt(count);
    expect(Math.abs(winShare - 0.5)).toBeLessThan(spread);
  }, 60_000);

  test("has a winner even if both have gone away", () => {
    const { drawCount } = comparePair(duel, 6, [sleep, sleep]);
    expect(drawCount).toBe(0);
  }, 60_000);

  test("is not won by a single key, held or hammered", () => {
    for (const [name, key] of Object.entries(keys)) {
      for (const [kind, press] of Object.entries({ hold, hammer })) {
        const some = duel.id === "wobbly-stack" ? 8 : count;
        const { winShare } = comparePair(duel, some, [press(key), "AVERAGE"]);
        expect(winShare, `${kind} ${name}`).toBeLessThan(0.45);
      }
    }
  }, 90_000);
});
