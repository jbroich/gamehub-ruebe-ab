import { expect, test } from "vitest";
import { kresseSays } from "../src/server/minigames/kresse-says.ts";
import {
  type Command,
  commands,
  type KresseSaysDetails,
  type Order,
} from "../src/shared/minigames/kresse-says.ts";
import { idle, type Input } from "../src/shared/movement.ts";
import { createRandom, drawFrom } from "../src/shared/random.ts";
import { expectFairPlaces, expectStrengthToCount } from "./crowd.ts";
import { playWithBots, type Trick } from "./play-with-bots.ts";

const keys: Readonly<Record<Command, Input>> = {
  LEFT: { ...idle, x: -1 },
  RIGHT: { ...idle, x: 1 },
  JUMP: { ...idle, z: -1 },
  DUCK: { ...idle, z: 1 },
};
const average = (count: number) =>
  Array.from({ length: count }, () => "AVERAGE" as const);

/**
 * Needs almost half a second to read the word and to choose one of four keys, and
 * sometimes takes the wrong one, or falls for it.
 */
function createPerson(seed: number): Trick {
  return (rules) => {
    const random = createRandom(31 * seed + 7);
    let known: Order["shownAt"];
    let press: { command: Command; at: number } | undefined;
    return (_, step) => {
      const { orders } = rules.details as KresseSaysDetails;
      const { command, shownAt, word } = orders.at(-1) ?? {};
      if (command && shownAt !== undefined && shownAt !== known) {
        known = shownAt;
        const isMoving =
          random() < (word === "ZACK" ? 0.96 : word ? 0.22 : 0.08);
        const wanted = random() < 0.07 ? drawFrom(random, commands) : command;
        const at = shownAt + 13 + 7 * random();
        press = isMoving ? { command: wanted, at } : undefined;
      }
      if (!press || step < press.at || step > press.at + 4) return idle;
      return { ...keys[press.command], seenStep: press.at };
    };
  };
}

test.each([4, 6])("a person wins about as often as a bot (%i)", (count) => {
  let wins = 0;
  const rounds = 200;
  for (let seed = 1; seed <= rounds; seed++) {
    const { rules } = playWithBots(kresseSays, seed, average(count), {
      0: createPerson(seed),
    });
    const [best = []] = rules.rank();
    if (best.includes(0)) wins += 1 / best.length;
  }
  expect(wins / rounds).toBeGreaterThan(0.55 / count);
  expect(wins / rounds).toBeLessThan(1.7 / count);
});

test("whoever only holds or hammers a key never wins", () => {
  const holds = keys.LEFT;
  const hammers: Trick = () => (_, step) => (step % 4 < 2 ? keys.JUMP : idle);
  for (let seed = 1; seed <= 20; seed++) {
    for (const trick of [holds, hammers]) {
      const { rules } = playWithBots(
        kresseSays,
        seed,
        ["WEAK", "WEAK", "WEAK", "WEAK"],
        { 0: trick },
      );
      expect(rules.rank()[0]).not.toContain(0);
    }
  }
});

test.each([2, 6])("no place at the start decides who wins (%i)", (count) => {
  expectFairPlaces(kresseSays, count);
});

test("a stronger bot wins more often", () => {
  expectStrengthToCount(kresseSays, 90);
});
