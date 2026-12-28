import { expect, test } from "vitest";
import { createFryingPanSounds } from "../../src/client/minigames/frying-pan/sounds.ts";
import {
  createFryingPanPawns,
  waves,
} from "../../src/shared/minigames/frying-pan.ts";
import { listenToGame } from "./listen-to-game.ts";

const pawns = createFryingPanPawns(4);
const [wave] = waves as [(typeof waves)[number]];
const open = () => listenToGame(createFryingPanSounds(), pawns);

test("it sizzles louder and louder until it glows", () => {
  const show = open();
  const heard: { name: string; step: number }[] = [];
  const volumes: number[] = [];
  for (let step = 1; step <= wave.glowsAt; step++) {
    const { names, kept } = show({ step });
    heard.push(...names.map((name) => ({ name, step })));
    if (step > wave.from) volumes.push(kept[0]?.options.volume ?? 0);
  }
  expect(heard).toEqual([
    { name: "Bratfett gas", step: wave.from },
    { name: "Bratfett glow", step: wave.glowsAt },
  ]);
  expect(volumes).toEqual(volumes.toSorted((one, other) => one - other));
  expect(volumes[0]).toBeLessThan(0.05);
  expect(volumes.at(-1)).toBe(1);
});

test("in between, it calms down", () => {
  const show = open();
  show({ step: wave.coolsAt + 14 });
  expect(show({ step: wave.coolsAt + 15 }).loops).toEqual([]);
});

test("everybody screams once for every blister, and each in their own way", () => {
  const show = open();
  const { glowsAt } = wave;
  const burn = (step: number, burntAt: number) =>
    show({ step, pawns: pawns.map((pawn) => ({ ...pawn, burntAt })) });
  show({ step: glowsAt });
  const { played } = burn(glowsAt + 1, glowsAt + 1);
  expect(played.map(({ name }) => name)).toEqual(
    pawns.map(() => "Bratfett scream"),
  );
  expect(new Set(played.map(({ options }) => options.pitch)).size).toBe(4);
  expect(burn(glowsAt + 2, glowsAt + 1).played).toEqual([]);
  expect(burn(glowsAt + 26, glowsAt + 26).played).toHaveLength(4);
});

test("the bell rings once for whoever is well done", () => {
  const show = open();
  const burntAt = wave.glowsAt;
  const done = pawns.map((pawn, at) =>
    at === 1 ? { ...pawn, blisters: 3, burntAt, y: -5 } : pawn,
  );
  show({ step: burntAt });
  const heard: string[] = [];
  for (let step = burntAt + 1; step < burntAt + 60; step++) {
    heard.push(...show({ step, pawns: done }).names);
  }
  expect(heard.filter((name) => name.includes("dish"))).toHaveLength(1);
});
