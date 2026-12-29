import { expect, test } from "vitest";
import { createHotPotatoSounds } from "../../src/client/minigames/hot-potato/sounds.ts";
import {
  createHotPotatoPawns,
  type HotPotatoDetails,
  hotPotato,
  PotatoYard,
} from "../../src/shared/minigames/hot-potato.ts";
import { listenToGame } from "./listen-to-game.ts";

const details: HotPotatoDetails = {
  figureCount: 4,
  batch: 0,
  potatoes: [
    {
      id: 0,
      spitAt: 10,
      passes: [
        { step: 38, to: 2 },
        { step: 90, to: 1, from: 2 },
      ],
      burst: { step: 220, position: 1, splashed: [] },
    },
  ],
  heat: [0, 0, 0, 0],
};

test("everything sounds when it is to be seen, and the hissing gets faster", () => {
  const show = listenToGame(
    createHotPotatoSounds(new PotatoYard(details)),
    createHotPotatoPawns(4),
  );
  const heard = new Map<string, number[]>();
  const hisses: number[] = [];
  for (let step = 1; step < 260; step++) {
    const { played } = show({ step: step + 6, seenStep: step });
    for (const { name } of played) {
      heard.set(name, [...(heard.get(name) ?? []), step]);
      if (name === "Heiße Knolle hiss") hisses.push(step);
    }
  }
  expect(heard.get("Heiße Knolle spit")).toEqual([10]);
  expect(heard.get("Heiße Knolle caught")).toEqual([38, 90]);
  expect(heard.get("Heiße Knolle burst")).toEqual([220]);
  const gaps = hisses
    .slice(1)
    .map((step, index) => step - (hisses[index] ?? 0));
  expect(gaps[0]).toBeGreaterThan(14);
  expect(gaps.at(-1)).toBeLessThan(9);
  expect(hisses.at(-1)).toBeLessThan(220);
  // The last gaps are all alike, although it might burst at any moment.
  const late = gaps.slice(-3);
  expect(Math.max(...late) - Math.min(...late)).toBeLessThanOrEqual(1);
  expect(38 + hotPotato.leastBurnSteps).toBeLessThan(220);
});
