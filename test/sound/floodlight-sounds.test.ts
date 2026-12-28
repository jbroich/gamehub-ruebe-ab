import { expect, test } from "vitest";
import { createFloodlightSounds } from "../../src/client/minigames/floodlight/sounds.ts";
import {
  createFloodlightRules,
  findYard,
  floodlight,
  readBeam,
} from "../../src/shared/minigames/floodlight.ts";
import { idle, type Input, type Pawn } from "../../src/shared/movement.ts";
import { listenToGame } from "./listen-to-game.ts";

/** Plays by the real rules. The first one is the guard, and we are a thief. */
function openYard() {
  const rules = createFloodlightRules({ figureCount: 4, random: () => 0 });
  let pawns = rules.pawns;
  let step = 0;
  const show = listenToGame(createFloodlightSounds(), pawns, 1);
  const heard: { name: string; step: number }[] = [];
  return {
    beam: () => readBeam(pawns[0] as Pawn),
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
}

test("a lamp only hums while it moves", () => {
  const { pass } = openYard();
  expect(pass().loops).toEqual([]);
  for (let count = 0; count < 5; count++) pass({ x: 1 });
  expect(pass({ x: 1 }).loops).toEqual(["Flutlicht lamp turns"]);
});

test("the light sounds higher and higher until it is too late", () => {
  const yard = openYard();
  yard.pass();
  const { x, z } = yard.beam();
  yard.put(x, z);
  const pitches: number[] = [];
  while (yard.stepsOf("blinded").length === 0) {
    const { kept } = yard.pass();
    const light = kept.find(({ name }) => name === "Flutlicht in the light");
    if (light) pitches.push(light.options.pitch ?? 0);
  }
  expect(pitches).toEqual(pitches.toSorted((one, other) => one - other));
  expect(pitches.length).toBeGreaterThan(floodlight.catchSteps - 4);
  expect(pitches.at(-1)).toBeGreaterThan(1.5);
  // Whoever sees nothing at all does not care about the light.
  for (let count = 0; count < floodlight.dazedSteps; count++) {
    expect(yard.pass().loops).toEqual([]);
  }
});

test("a crate is heard when it is lifted, and when it is on the cart", () => {
  const { pass, put, stepsOf } = openYard();
  const { piles, safeZ } = findYard(4);
  const [pile] = piles;
  pass();
  put(pile?.x ?? 0, (pile?.z ?? 0) + 0.8);
  for (let count = 0; count < floodlight.liftSteps + 1; count++) pass();
  expect(stepsOf("crate")).toEqual([1 + floodlight.liftSteps]);
  put(-6, safeZ + 0.2);
  pass();
  pass();
  expect(stepsOf("crate on the cart")).toHaveLength(1);
  expect(stepsOf("crate")).toHaveLength(1);
});
