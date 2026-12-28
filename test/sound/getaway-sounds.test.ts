import { expect, test } from "vitest";
import { createGetawaySounds } from "../../src/client/minigames/getaway/sounds.ts";
import {
  createVans,
  getaway,
  type GetawayDetails,
  Road,
  type Roadblock,
} from "../../src/shared/minigames/getaway.ts";
import { idle, type Input, type Pawn } from "../../src/shared/movement.ts";
import { listenToGame } from "./listen-to-game.ts";

const details: GetawayDetails = {
  seed: 1,
  crews: [
    [0, 1, 2],
    [3, 4, 5],
  ],
};
const press: Input = { ...idle, jump: true };
const engine = "Fluchtwagen engine";

/** Both vans on a road without anything on it, unless a test says so. */
function open(ways: readonly [number, number], blocks: Roadblock[] = []) {
  const road = new Road(details);
  Object.assign(road, { blocks });
  let pawns: readonly Pawn[] = createVans(details).map((pawn, position) => {
    const way = ways[position < 3 ? 0 : 1];
    return { ...pawn, x: 0, z: pawn.z - way, velocityZ: -12 };
  });
  const show = listenToGame(createGetawaySounds(road), pawns);
  let step = 0;
  return (steps: number, inputs: (step: number) => Record<number, Input>) => {
    const names: string[] = [];
    let loops: string[] = [];
    for (; steps > 0; steps--) {
      step++;
      const now = inputs(step);
      pawns = road.move(
        pawns,
        pawns.map((_, position) => now[position] ?? idle),
        step,
      );
      const heard = show({ step, pawns });
      names.push(...heard.names);
      loops = heard.loops;
    }
    return { names, loops };
  };
}

test("ballast lands, and breaks if somebody drives into it", () => {
  const run = open([9, 0]);
  const { names, loops } = run(60, (step) => ({
    1: step === 1 ? press : idle,
  }));
  expect(names).toEqual([
    "crate lands",
    "Fluchtwagen tires",
    "Fluchtwagen ballast breaks",
  ]);
  expect(loops).toEqual([engine, engine]);
});

test("whatever is swept away sounds like a broom", () => {
  const run = open([12, 0]);
  // Just in time, it hits a few steps later.
  const { names } = run(70, (step) => ({
    1: step === 1 ? press : idle,
    5: step === 19 ? press : idle,
  }));
  expect(names).toContain("Fluchtwagen broom");
  expect(names).not.toContain("Fluchtwagen ballast breaks");
});

test("whatever stands on the road crashes once", () => {
  const barrier: Roadblock = {
    id: 0,
    kind: "BARRIER",
    x: 0,
    z: -24,
    halfWidth: 1.3,
    halfDepth: 0.3,
    height: 1,
  };
  const { names } = open([10, 0], [barrier])(90, () => ({}));
  expect(names).toEqual(["Fluchtwagen tires", "Fluchtwagen crash"]);
});

test("the bridge rings once it is close", () => {
  const far = open([20, 20])(2, () => ({}));
  expect(far.loops).not.toContain("Fluchtwagen bridge");
  const { length } = getaway;
  const close = open([length - 60, length - 70])(2, () => ({}));
  expect(close.loops).toContain("Fluchtwagen bridge");
});
