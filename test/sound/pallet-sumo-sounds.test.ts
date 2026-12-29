import { expect, test } from "vitest";
import { createPalletSumoSounds } from "../../src/client/minigames/pallet-sumo/sounds.ts";
import {
  createPalletSumoPawns,
  Pallet,
  palletSumo,
} from "../../src/shared/minigames/pallet-sumo.ts";
import type { Pawn } from "../../src/shared/movement.ts";
import { listenToGame } from "./listen-to-game.ts";

const pawns = createPalletSumoPawns();
const withFirst = (changes: Partial<Pawn>) =>
  pawns.map((pawn, position) =>
    position === 0 ? { ...pawn, ...changes } : pawn,
  );

function open() {
  const pallet = new Pallet({ breaks: [], falls: [] });
  const show = listenToGame(createPalletSumoSounds(pallet), pawns);
  return { pallet, show };
}

test("a plank creaks as soon as it is announced, breaks and gets wet", () => {
  const { pallet, show } = open();
  show({ step: 60 });
  const step = 60 + palletSumo.announcedSteps;
  pallet.details = { breaks: [{ side: "LEFT", step }], falls: [] };
  const { played } = show({ step: 64 });
  expect(played.map(({ name }) => name)).toEqual(["Palettensumo plank creaks"]);
  // From where it is to be seen, and quicker because the news came late.
  expect(played[0]?.options.pan).toBeLessThan(0);
  expect(played[0]?.options.pitch).toBeGreaterThan(1);
  expect(show({ step: 80 }).names).toEqual([]);
  expect(show({ step }).names).toEqual(["Palettensumo plank breaks"]);
  expect(show({ step: step + 10 }).names).toEqual([]);
  expect(show({ step: step + 22 }).names).toEqual(["small splash"]);
});

test("somebody falls, goes under and comes back at the hook", () => {
  const { show } = open();
  show({ step: 60 });
  expect(show({ step: 61, pawns: withFirst({ y: -0.4 }) }).names).toEqual([]);
  expect(show({ step: 70, pawns: withFirst({ y: -5 }) }).names).toEqual([
    "splash",
  ]);
  expect(show({ step: 80, pawns: withFirst({ y: -9 }) }).names).toEqual([]);
  expect(show({ step: 90, pawns: withFirst({ y: 3 }) }).names).toEqual([
    "Palettensumo crane",
  ]);
});

test("the new planks are hammered on between two rounds, but not after the last", () => {
  const { pallet, show } = open();
  show({ step: 60 });
  const fallAt = (step: number) =>
    ({ step, loser: 0, reason: "SHOVED" }) as const;
  pallet.details = { breaks: [], falls: [fallAt(62)] };
  const repairedAt = 62 + palletSumo.repairSteps;
  expect(show({ step: repairedAt - 1 }).names).toEqual([]);
  expect(show({ step: repairedAt + 1 }).names).toEqual([
    "Palettensumo planks return",
  ]);
  pallet.details = {
    breaks: [],
    falls: [fallAt(62), fallAt(300), fallAt(500)],
  };
  show({ step: 499 });
  expect(show({ step: 500 + palletSumo.repairSteps + 1 }).names).toEqual([]);
});
