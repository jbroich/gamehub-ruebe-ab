import { describe, expect, test } from "vitest";
import { crosscut } from "../src/server/minigames/crosscut.ts";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import {
  findCrew,
  findOrder,
  readSaw,
} from "../src/shared/minigames/crosscut.ts";
import { idle } from "../src/shared/movement.ts";
import { createRandom } from "./network.ts";
import { playWithBots, type Trick } from "./play-with-bots.ts";

type Hands = Readonly<Record<number, Trick>>;

/** Far apart, because neighboring seeds begin alike. */
const seedOf = (round: number) => (round + 1) * 104_729;

function compare(
  count: number,
  strengths: readonly BotStrength[],
  tricks: Hands = {},
) {
  const rounds = Array.from({ length: count }, (_, round) =>
    playWithBots(crosscut, seedOf(round), strengths, tricks),
  );
  const seconds = rounds.map((round) => round.seconds);
  const isWonByFirst = rounds.filter(({ rules }) => {
    const ranking = rules.rank();
    return ranking.length === 2 && ranking[0]?.includes(0);
  });
  return {
    winShare: isWonByFirst.length / count,
    averageSeconds: seconds.reduce((sum, one) => sum + one, 0) / count,
  };
}

const fill = (count: number, strength: BotStrength) =>
  Array<BotStrength>(count).fill(strength);

test.each([4, 6])("%i equal bots are fair and take long enough", (count) => {
  const { winShare, averageSeconds } = compare(150, fill(count, "AVERAGE"));
  expect(winShare).toBeGreaterThan(0.38);
  expect(winShare).toBeLessThan(0.62);
  expect(averageSeconds).toBeGreaterThan(28);
  expect(averageSeconds).toBeLessThan(39);
});

test("the stronger team wins more often, but a weak one gets far", () => {
  const strong = fill(3, "STRONG");
  const { winShare } = compare(80, [...strong, ...fill(3, "AVERAGE")]);
  expect(winShare).toBeGreaterThan(0.6);
  const { averageSeconds } = compare(40, fill(4, "WEAK"));
  expect(averageSeconds).toBeLessThan(40.1);
});

describe("tricks that must not work", () => {
  const hold: Trick = () => () => ({ ...idle, jump: true });
  const hammer: Trick = () => (_, step) => ({ ...idle, jump: step % 4 < 2 });
  const swingBlindly: Trick = () => (_, step) => ({
    ...idle,
    jump: step % 30 < 15,
  });

  test.each([
    ["always holding on", hold],
    ["hammering on the key", hammer],
  ])("%s, even with a good partner", (_, trick) => {
    const bots: BotStrength[] = ["STRONG", "STRONG", "WEAK", "WEAK"];
    expect(compare(30, bots, { 0: trick }).winShare).toBeLessThan(0.05);
  });

  test("counting instead of looking at the saw, for both at once", () => {
    const tricks = { 0: swingBlindly, 1: swingBlindly };
    const { winShare } = compare(30, fill(4, "WEAK"), tricks);
    expect(winShare).toBeLessThan(0.05);
  });

  test("hitting the wedge all the time, or never", () => {
    const bots = fill(6, "AVERAGE");
    for (const trick of [hold, hammer, swingBlindly]) {
      expect(compare(30, bots, { 1: trick }).winShare).toBeLessThan(0.05);
    }
    const never: Trick = () => () => idle;
    expect(compare(30, bots, { 1: never }).winShare).toBeLessThan(0.05);
  });
});

test("whoever does what the sign says wins about their share", () => {
  /** Needs a moment for it, and that moment differs. */
  const random = createRandom(5);
  const obey =
    (position: number): Trick =>
    () => {
      let isHolding = false;
      let changesAt = Infinity;
      return (pawns, step) => {
        const crew = findCrew(0, pawns.length);
        const order = findOrder(pawns, position, crew, readSaw(pawns, crew));
        const isWanted = order === "PULL";
        if (isWanted === isHolding) changesAt = Infinity;
        else if (changesAt === Infinity) {
          const delay = isHolding ? 4 : 6;
          changesAt = step + delay + 2.5 * (random() + random() - 1);
        }
        if (step >= changesAt) isHolding = isWanted;
        return { ...idle, jump: isHolding };
      };
    };
  const { winShare } = compare(80, fill(4, "AVERAGE"), {
    0: obey(0),
    1: obey(1),
  });
  expect(winShare).toBeGreaterThan(0.35);
  expect(winShare).toBeLessThan(0.85);
});
