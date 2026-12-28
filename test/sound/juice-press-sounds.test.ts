import { expect, test } from "vitest";
import { createJuicePressSounds } from "../../src/client/minigames/juice-press/sounds.ts";
import {
  countPlates,
  createJuicePressRules,
  juicePress,
  type JuicePressDetails,
  readPress,
} from "../../src/shared/minigames/juice-press.ts";
import { idle, type Input, type Pawn } from "../../src/shared/movement.ts";
import { createRandom } from "../../src/shared/random.ts";
import { listenToGame } from "./listen-to-game.ts";

/** Plays by the real rules, and hears it as somebody below the plate does. */
function openHall() {
  const rules = createJuicePressRules({
    figureCount: 4,
    random: createRandom(1),
  });
  let pawns: readonly Pawn[] = rules.pawns;
  let step = 0;
  const show = listenToGame(
    createJuicePressSounds(() => rules.details),
    pawns,
    1,
  );
  const heard: { name: string; step: number }[] = [];
  const hall = {
    rules,
    heard,
    phase: () => readPress(pawns[0] as Pawn).phase,
    stepsOf: (name: string) =>
      heard
        .filter((one) => one.name === `Saftpresse ${name}`)
        .map((one) => one.step),
    /** What only the operator does. */
    pass(input: Partial<Input> = {}) {
      const inputs = pawns.map((_, at) => ({
        ...idle,
        ...(at === 0 && input),
      }));
      pawns = rules.step(pawns, inputs, ++step);
      const moment = show({ step, seenStep: step, pawns });
      heard.push(...moment.names.map((name) => ({ name, step })));
      return moment;
    },
    drop() {
      while (hall.phase() !== "UP") hall.pass();
      hall.pass({ jump: true });
      while (hall.phase() !== "DOWN") hall.pass();
    },
  };
  return hall;
}

test("the warning comes long enough before the crash", () => {
  const { drop, stepsOf } = openHall();
  drop();
  const [[warned = 0], [crashed = 0]] = [stepsOf("warning"), stepsOf("crash")];
  expect(crashed - warned).toBe(juicePress.fallSteps);
});

test("the pump only runs while a plate moves", () => {
  const { pass, drop, phase } = openHall();
  expect(pass().loops).toEqual([]);
  for (let count = 0; count < 5; count++) pass({ x: 1 });
  expect(pass({ x: 1 }).loops).toEqual(["Saftpresse hydraulics"]);
  drop();
  expect(pass().loops).toEqual([]);
  while (phase() !== "RISING") pass();
  expect(pass().loops).toEqual(["Saftpresse hydraulics"]);
});

test("whoever is hit splashes when it is seen, and pops up again", () => {
  const rules = openHall().rules;
  const details: JuicePressDetails = {
    ...(rules.details as JuicePressDetails),
    squashedAt: [null, 50, null, 50],
  };
  const show = listenToGame(
    createJuicePressSounds(() => details),
    rules.pawns,
    1,
  );
  const heard: { name: string; seenStep: number }[] = [];
  for (let seenStep = 45; seenStep < 120; seenStep++) {
    const { names } = show({ step: seenStep + 6, seenStep });
    heard.push(...names.map((name) => ({ name, seenStep })));
  }
  const upAt = 50 + juicePress.flatSteps;
  expect(heard).toEqual([
    { name: "Saftpresse juice", seenStep: 50 },
    { name: "Saftpresse juice", seenStep: 50 },
    { name: "Saftpresse pop", seenStep: upAt },
    { name: "Saftpresse pop", seenStep: upAt },
  ]);
});

test("the alarm counts the last three plates", () => {
  const { rules } = openHall();
  const [operator, ...runners] = rules.pawns as [Pawn, ...Pawn[]];
  const { gauges = [] } = operator.ride ?? {};
  const show = listenToGame(
    createJuicePressSounds(() => rules.details as JuicePressDetails),
    rules.pawns,
    1,
  );
  const alarms: number[] = [];
  for (let plate = 0; plate <= countPlates(4); plate++) {
    const ride = { gauges, marks: [0, 5, plate, 0] };
    const pawns = [{ ...operator, ride }, ...runners];
    const { names } = show({ step: 10 + plate, pawns });
    if (names.includes("Saftpresse alarm")) alarms.push(countPlates(4) - plate);
  }
  expect(alarms).toEqual([3, 2, 1]);
});
