import { expect, test } from "vitest";
import type { Moment } from "../src/client/minigames/moment.ts";
import { ratRace } from "../src/client/minigames/rat-race/rat-race.ts";
import { createRats, Yard } from "../src/shared/minigames/rat-race.ts";
import type { Pawn } from "../src/shared/movement.ts";

const details = { seed: 1, figureCount: 4, gone: [] };
const yard = new Yard(1, 4);
const open = () => ratRace.start(details, 4);

function showAt(places: readonly number[], changes: Partial<Pawn> = {}) {
  const [first, ...others] = createRats(1, 4).map((rat, position) => ({
    ...rat,
    x: places[position] ?? 0,
  }));
  const moment: Moment = {
    phase: "PLAYING",
    startsIn: 0,
    step: 100,
    seenStep: 96,
    pawns: [{ ...(first as Pawn), ...changes }, ...others],
    winners: [],
  };
  return moment;
}
const ride = ({ broken = -1, eaten = -1, place = 0 }) => ({
  ride: { gauges: [0], marks: [4, 0, broken, eaten, place, 0, 0] },
});

test("the cards show who is first, second and so on", () => {
  const round = open();
  const read = (moment: Moment) =>
    moment.pawns.map(
      (_, position) => round.readScore?.(position, moment)?.text,
    );
  expect(read(showAt([0, 0, 0, 0]))).toEqual(["1.", "1.", "1.", "1."]);
  expect(read(showAt([9, 7, 5, 3]))).toEqual(["1.", "2.", "3.", "4."]);
  // By a whisker is not enough, and nobody flickers.
  expect(read(showAt([9, 9.3, 5, 3]))).toEqual(["1.", "1.", "3.", "4."]);
  expect(read(showAt([9, 10, 5, 3]))).toEqual(["2.", "1.", "3.", "4."]);
  // Whoever has arrived stays first, however far the others roll on.
  const arrived = showAt([200, 203, 5, 3], ride({ place: 1 }));
  expect(read(arrived)[0]).toBe("1.");
});

test("everything that happens to a rat is told once", () => {
  const round = open();
  const find = (changes: Partial<Pawn>) => {
    const [before, now] = [showAt([9]), showAt([9], changes)];
    expect(round.findHappenings?.(now, now)).toEqual([]);
    return round.findHappenings?.(now, before)[0];
  };
  const bin = yard.rubbish.find(({ kind }) => kind === "BIN");
  expect(find(ride({ broken: bin?.id ?? -1 }))).toMatchObject({
    kind: "HIT",
    position: 0,
    text: "Schepper!",
  });
  const eaten = yard.food[0]?.id ?? -1;
  expect(find(ride({ eaten }))).toMatchObject({ kind: "TAKE", position: 0 });
  const arrived = { kind: "BRING", position: 0, text: "2. Platz" };
  expect(find(ride({ place: 2 }))).toEqual(arrived);
});

test("the arrow leads to the next cheese, until somebody eats it", () => {
  const round = open();
  const [meal] = yard.food;
  if (!meal) throw new Error("Every yard has some");
  const near = showAt([meal.x - 6]);
  const target = round.findTarget?.(0, near);
  expect(target?.[0]).toBe(meal.x);
  const meals = yard.food.filter(({ x }) => x === meal.x);
  round.update({ ...details, gone: meals.map(({ id }) => [id, 50]) });
  expect(round.findTarget?.(0, near)?.[0]).not.toBe(meal.x);
});
