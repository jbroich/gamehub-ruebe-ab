import { expect, test } from "vitest";
import { createGetawaySounds } from "../../src/client/minigames/getaway/sounds.ts";
import {
  createVans,
  getaway,
  type GetawayDetails,
  type Plan,
  Road,
} from "../../src/shared/minigames/getaway.ts";
import { idle, type Pawn } from "../../src/shared/movement.ts";
import { listenToGame } from "./listen-to-game.ts";

const details: GetawayDetails = {
  seed: 1,
  crews: [
    [0, 1],
    [2, 3],
  ],
};

/** A single car or truck behind the first van, which throws in these steps. */
function listen(
  kind: Plan["kind"],
  warnsAt: number,
  throwsAt: readonly number[],
  steps = 130,
) {
  const road = new Road(details);
  const plan: Plan = { id: 0, kind, x: -2.4, entersAt: 0, warnsAt };
  Object.assign(road, { plans: [plan] });
  let pawns: readonly Pawn[] = createVans(details);
  const show = listenToGame(createGetawaySounds(road), pawns);
  const names: string[] = [];
  const loops = new Set<string>();
  for (let step = 1; step <= steps; step++) {
    const inputs = pawns.map((_, position) => ({
      ...idle,
      jump: position === 1 && throwsAt.includes(step),
    }));
    pawns = road.move(pawns, inputs, step);
    const heard = show({ step, pawns });
    names.push(...heard.names);
    for (const loop of heard.loops) loops.add(loop);
  }
  return { names, loops: [...loops] };
}

test("a barrel lands, rolls, and a car crashes", () => {
  const { names, loops } = listen("CAR", 900, [50]);
  expect(names).toEqual(["barrel lands", "Fluchtwagen crash"]);
  expect(loops).toContain("Fluchtwagen barrel");
  expect(loops).toContain("Fluchtwagen siren");
});

test("a truck only wobbles at first", () => {
  const { names } = listen("TRUCK", 900, [50]);
  expect(names).toEqual(["barrel lands", "Fluchtwagen truck"]);
});

test("being rammed squeals", () => {
  const { names } = listen("CAR", 60, []);
  expect(names).toEqual(["Fluchtwagen tires", "Fluchtwagen crash"]);
});

test("the bridge rings before the round is over", () => {
  const road = new Road(details);
  Object.assign(road, { plans: [] });
  const pawns = createVans(details);
  const show = listenToGame(createGetawaySounds(road), pawns);
  expect(show({ step: 100 }).loops).not.toContain("Fluchtwagen bridge");
  const { loops } = show({ step: getaway.duration - 60 });
  expect(loops).toContain("Fluchtwagen bridge");
});
