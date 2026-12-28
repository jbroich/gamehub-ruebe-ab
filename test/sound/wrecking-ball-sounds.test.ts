import { expect, test } from "vitest";
import { createWreckingBallSounds } from "../../src/client/minigames/wrecking-ball/sounds.ts";
import {
  type Ball,
  createWreckingBallRules,
  swings,
} from "../../src/shared/minigames/wrecking-ball.ts";
import { hasFallen, idle, type Pawn } from "../../src/shared/movement.ts";
import { createRandom } from "../../src/shared/random.ts";
import { listenToGame } from "./listen-to-game.ts";

/**
 * Plays by the real rules. Everybody is far away from the first lane, except for
 * those whom the test puts somewhere.
 */
function startGame(places: Readonly<Record<number, Partial<Pawn>>> = {}) {
  const rules = createWreckingBallRules({
    figureCount: 4,
    random: createRandom(1),
  });
  const { ball } = rules;
  let pawns = rules.pawns.map((pawn, at): Pawn => {
    const x = at * 1.6 - 2.4;
    return {
      ...pawn,
      x,
      z: findLaneZ(ball, x) > 0 ? -2.4 : 2.4,
      ...places[at],
    };
  });
  const show = listenToGame(createWreckingBallSounds(ball), pawns);
  const heard: { name: string; step: number }[] = [];
  let step = 0;
  return {
    ball,
    heard,
    stepsOf: (name: string) =>
      heard.filter((one) => one.name === name).map((one) => one.step),
    pass() {
      const inputs = pawns.map(() => idle);
      pawns = rules.step(pawns, inputs, ++step);
      const moment = show({ step, seenStep: step, pawns });
      heard.push(...moment.names.map((name) => ({ name, step })));
      return { ...moment, pawns, step };
    },
  };
}

/** Where the first swing passes. */
function findLaneZ(ball: Ball, x: number): number {
  const lane = ball.findLane(swings[0] as (typeof swings)[number]);
  if (!lane) throw new Error("Nobody sees the shadow");
  const { from, to } = lane;
  return from.z + ((x - from.x) * (to.z - from.z)) / (to.x - from.x);
}

test("it says DONG in the moment somebody is hit, and only once", () => {
  const { ball } = startGame();
  const hit = startGame({ 2: { x: 0, z: findLaneZ(ball, 0) } });
  let hitAt: number | undefined;
  for (let count = 0; count < (swings[0]?.to ?? 0); count++) {
    const { pawns, step } = hit.pass();
    if (hasFallen(pawns[2] as Pawn)) hitAt ??= step;
  }
  expect(hitAt).toBeDefined();
  expect(hit.stepsOf("Abrissbirne DONG")).toEqual([hitAt]);
});

test("the ball is loudest where it is fastest, and silent at the turn", () => {
  const { pass } = startGame();
  const { from = 0, to = 0 } = swings[0] ?? {};
  while (pass().step < from);
  const volumes = Array.from({ length: to - from }, () => {
    const [swing] = pass().kept;
    return swing?.options.volume ?? 0;
  });
  const loudest = volumes.indexOf(Math.max(...volumes));
  expect(Math.abs(loudest - volumes.length / 2)).toBeLessThan(4);
  expect(volumes[0]).toBeLessThan(0.05);
  expect(volumes.at(-1)).toBeLessThan(0.05);
});

test("the packet is heard when it lands, not when the page knows of it", () => {
  const { ball, pass, stepsOf } = startGame();
  const { packets } = ball.details;
  const last = Math.max(...packets.map(({ smashedAt }) => smashedAt));
  while (pass().step < last);
  expect(stepsOf("Abrissbirne pay packet")).toEqual(
    packets.map(({ landsAt }) => landsAt),
  );
  expect(stepsOf("Abrissbirne packet bursts")).toEqual(
    packets.map(({ smashedAt }) => smashedAt),
  );
});

test("whoever grabs it hears cash instead", () => {
  const [packet] = startGame().ball.details.packets;
  if (!packet) throw new Error("There is no packet");
  const { x, z, landsAt, smashedAt } = packet;
  const game = startGame({ 1: { x, z } });
  while (game.pass().step < smashedAt + 5);
  expect(game.stepsOf("cash is caught")).toEqual([landsAt]);
  expect(game.stepsOf("Abrissbirne packet bursts")).toEqual([]);
});
