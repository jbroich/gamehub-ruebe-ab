import { expect, test } from "vitest";
import { createFloodlightSounds } from "../../src/client/minigames/floodlight/sounds.ts";
import {
  createFloodlightRules,
  floodlight,
  type FloodlightDetails,
  readBeams,
} from "../../src/shared/minigames/floodlight.ts";
import { idle, type Input, type Pawn } from "../../src/shared/movement.ts";
import { listenToGame } from "./listen-to-game.ts";

/** Plays by the real rules. The first one is the guard, and we are a thief. */
function openYard() {
  const rules = createFloodlightRules({ figureCount: 4, random: () => 0 });
  let pawns = rules.pawns;
  let step = 0;
  const show = listenToGame(
    createFloodlightSounds(() => rules.details),
    pawns,
    1,
  );
  const heard: { name: string; step: number }[] = [];
  const yard = {
    details: () => rules.details as FloodlightDetails,
    spots: () => readBeams(pawns[0] as Pawn).spots,
    put(x: number, z: number) {
      pawns = pawns.map((pawn, at) => (at === 1 ? { ...pawn, x, z } : pawn));
    },
    pass(guard: Partial<Input> = {}) {
      const inputs = pawns.map((_, at) => ({
        ...idle,
        ...(at === 0 && guard),
      }));
      pawns = rules.step(pawns, inputs, ++step);
      const moment = show({ step, seenStep: step, pawns });
      heard.push(...moment.names.map((name) => ({ name, step })));
      return moment;
    },
    stepsOf: (name: string) =>
      heard
        .filter((one) => one.name === `Flutlicht ${name}`)
        .map((one) => one.step),
  };
  return yard;
}

test("a lamp only hums while it moves, and clunks for the next one", () => {
  const { pass, stepsOf } = openYard();
  expect(pass().loops).toEqual([]);
  for (let count = 0; count < 5; count++) pass({ x: 1 });
  expect(pass({ x: 1 }).loops).toEqual(["Flutlicht lamp turns"]);
  // The key is held down, but that only counts once.
  pass({ jump: true });
  pass({ jump: true });
  expect(stepsOf("switch")).toEqual([8]);
});

test("the light sounds higher and higher until it is too late", () => {
  const yard = openYard();
  yard.pass();
  const [spot] = yard.spots();
  yard.put(spot?.x ?? 0, (spot?.z ?? 0) + 0.9);
  const pitches: number[] = [];
  while (yard.stepsOf("blinded").length === 0) {
    const { kept } = yard.pass();
    const light = kept.find(({ name }) => name === "Flutlicht in the light");
    if (light) pitches.push(light.options.pitch ?? 0);
  }
  expect(pitches).toEqual(pitches.toSorted((one, other) => one - other));
  expect(pitches.length).toBeGreaterThan(floodlight.blindSteps - 4);
  expect(pitches.at(-1)).toBeGreaterThan(1.5);
  const { blindedAt } = yard.details().thieves[1] ?? {};
  expect(yard.stepsOf("blinded")).toEqual([blindedAt]);
  // Whoever sees nothing at all does not care about the light.
  for (let count = 0; count < floodlight.dazedSteps; count++) {
    expect(yard.pass().loops).toEqual([]);
  }
});

test("a crate is heard when it is taken, and when it is on the cart", () => {
  const { pass, put, stepsOf } = openYard();
  pass();
  put(floodlight.loot.places[0], floodlight.loot.z + 0.5);
  pass();
  pass();
  expect(stepsOf("crate")).toEqual([2]);
  put(-6, floodlight.safeZ + 0.2);
  pass();
  pass();
  expect(stepsOf("crate on the cart")).toEqual([4]);
  expect(stepsOf("crate")).toEqual([2]);
});
