import { expect, test } from "vitest";
import { createSmugglerBoatSounds } from "../../src/client/minigames/smuggler-boat/sounds.ts";
import {
  Canal,
  createBoats,
  type SmugglerBoatDetails,
} from "../../src/shared/minigames/smuggler-boat.ts";
import { idle, type Pawn } from "../../src/shared/movement.ts";
import { packKeys } from "../../src/shared/vehicle.ts";
import { listenToGame } from "./listen-to-game.ts";

const details: SmugglerBoatDetails = {
  seed: 1,
  crews: [
    [0, 1],
    [2, 3],
  ],
};
const boats = createBoats(details);
const canal = new Canal(details);
const open = () => listenToGame(createSmugglerBoatSounds(canal), boats);

/** The first boat, with some of its oars in the water. */
const pullWith = (...rowers: readonly number[]): Pawn[] =>
  boats.map((pawn, position) => {
    const [, ...marks] = pawn.ride?.marks ?? [];
    const keys = packKeys({ ...idle, jump: rowers.includes(position) });
    const gauges = pawn.ride?.gauges ?? [];
    return { ...pawn, ride: { gauges, marks: [keys, ...marks] } };
  });

test("two oars at once sound different from a single one", () => {
  const show = open();
  show({ step: 1 });
  const alone = show({ step: 2, pawns: pullWith(0) });
  expect(alone.names).toEqual(["Schmugglerboot oar"]);
  expect(show({ step: 3, pawns: pullWith(0) }).names).toEqual([]);
  show({ step: 4, pawns: pullWith() });
  const together = show({ step: 5, pawns: pullWith(0, 1) });
  expect(together.names).toEqual(["Schmugglerboot both oars"]);
});

test("a buoy rings, and a barge does not", () => {
  const crashInto = (rest: number) => {
    const show = open();
    show({ step: 1 });
    const crashed = boats.map((pawn, position) => {
      if (position > 1) return pawn;
      const { gauges = [], marks = [] } = pawn.ride ?? {};
      const [keys = 0] = marks;
      const ride = { gauges, marks: position === 0 ? [keys, rest] : marks };
      return { ...pawn, staggerSteps: 12, ride };
    });
    return show({ step: 2, pawns: crashed }).names;
  };
  expect(crashInto(70)).toEqual(["Schmugglerboot buoy", "small splash"]);
  expect(crashInto(0)).toEqual(["Schmugglerboot barge", "small splash"]);
});

test("every barge sounds its horn once before it meets a boat", () => {
  const show = open();
  let horns = 0;
  const count = canal
    .hazardsAt(0)
    .filter(({ kind }) => kind === "BARGE").length;
  for (let step = 1; step < 900; step++) {
    // Nobody is that fast and that lucky.
    const pawns = boats.map((pawn) => ({ ...pawn, x: pawn.x + step * 0.13 }));
    const { names } = show({ step, pawns });
    horns += names.filter((name) => name === "Schmugglerboot horn").length;
  }
  expect(horns).toBe(count);
});

test("the gate is heard once, when somebody begins to push", () => {
  const show = open();
  show({ step: 1 });
  const openTo = (steps: number) =>
    boats.map((pawn, position) => {
      const { gauges = [], marks = [] } = pawn.ride ?? {};
      const ride = { gauges, marks: [marks[0] ?? 0, marks[1] ?? 0, steps] };
      return position === 0 ? { ...pawn, ride } : pawn;
    });
  const gate = ["Schmugglerboot gate"];
  expect(show({ step: 2, pawns: openTo(1) }).names).toEqual(gate);
  expect(show({ step: 3, pawns: openTo(2) }).names).toEqual([]);
  expect(show({ step: 4, pawns: openTo(56) }).names).toEqual([]);
});
