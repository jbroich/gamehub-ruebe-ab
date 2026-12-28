import { expect, test } from "vitest";
import { createSmugglerBoatSounds } from "../../src/client/minigames/smuggler-boat/sounds.ts";
import {
  beats,
  Canal,
  createBoats,
  type SmugglerBoatDetails,
} from "../../src/shared/minigames/smuggler-boat.ts";
import { idle, type Pawn } from "../../src/shared/movement.ts";
import { listenToGame } from "./listen-to-game.ts";

const details: SmugglerBoatDetails = {
  crews: [
    [0, 1],
    [2, 3],
  ],
};
const canal = new Canal(details);
const [first = 0] = beats;

/** Rows until the first beat is over, everybody that late, and listens. */
function row(lates: readonly number[]) {
  let pawns: readonly Pawn[] = createBoats(details);
  const show = listenToGame(createSmugglerBoatSounds(canal), pawns);
  const heard: { name: string; at: number }[] = [];
  for (let step = 1; step < first + 20; step++) {
    const inputs = pawns.map((_, position) => {
      const pressed = first + (lates[position] ?? Infinity);
      return { ...idle, jump: step >= pressed && step < pressed + 4 };
    });
    pawns = canal.move(pawns, inputs, step);
    for (const { name, options } of show({ step, pawns }).played) {
      heard.push({ name, at: step + (options.delay ?? 0) * 30 });
    }
  }
  return heard;
}

test("the drum is exactly on the beat, and the chords follow", () => {
  const heard = row([]);
  const drums = heard.filter(({ name }) => name === "Schmugglerboot drum");
  expect(drums).toHaveLength(1);
  expect(drums[0]?.at).toBeCloseTo(first);
  const chords = heard.filter(({ name }) => name === "Schmugglerboot minor");
  expect(chords).toHaveLength(2);
  expect(chords[0]?.at).toBeGreaterThan(first + 10);
});

test("good strokes, bad ones and those of the whole crew are told apart", () => {
  const namesOf = (lates: readonly number[]) =>
    row(lates).map(({ name }) => name);
  expect(namesOf([0])).toContain("Schmugglerboot oar");
  expect(namesOf([0])).not.toContain("Schmugglerboot whole crew");
  expect(namesOf([14])).toContain("Schmugglerboot slip");
  expect(namesOf([0, 1])).toContain("Schmugglerboot whole crew");
});
