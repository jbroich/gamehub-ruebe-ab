import { expect, test } from "vitest";
import { createCleaverSounds } from "../../src/client/minigames/cleaver/sounds.ts";
import {
  cleaver,
  createCleaverRules,
  planBoard,
  readState,
} from "../../src/shared/minigames/cleaver.ts";
import { idle, type Input, type Pawn } from "../../src/shared/movement.ts";
import { listenToGame } from "./listen-to-game.ts";

const { homeX, flagX } = planBoard(4);

/** Plays by the real rules. The first one sits on the cleaver. */
function startRound(runner: Partial<Pawn> = {}) {
  const rules = createCleaverRules({ figureCount: 4 });
  let pawns = rules.pawns.map((pawn, at): Pawn => ({
    ...pawn,
    ...(at === 1 && runner),
  }));
  const sounds = createCleaverSounds(rules.board);
  const show = listenToGame(sounds, pawns, 1);
  const heard: { name: string; step: number }[] = [];
  let step = 0;
  const pass = (steer: Readonly<Record<number, Partial<Input>>> = {}) => {
    const inputs = pawns.map((_, at) => ({ ...idle, ...steer[at] }));
    pawns = rules.step(pawns, inputs, ++step);
    const { names } = show({ step, seenStep: step, pawns });
    heard.push(
      ...names.map((name) => ({ name: name.replace("Hackbeil ", ""), step })),
    );
  };
  const state = () => readState(pawns[0] as Pawn);
  return {
    sounds,
    heard,
    pass,
    state,
    names: () => heard.map(({ name }) => name),
    strike() {
      pass({ 0: { jump: true } });
      while ((pawns[0]?.y ?? 0) > 0) pass();
    },
    waitUntil(wanted: ReturnType<typeof state>) {
      while (state() !== wanted) pass();
    },
  };
}

test("every blow is announced long enough before it hits", () => {
  const { strike, heard } = startRound();
  strike();
  expect(heard).toEqual([
    { name: "announcement", step: 1 },
    { name: "blow", step: cleaver.announceSteps + cleaver.fallSteps },
  ]);
});

test("whoever is below it falls into slices, once", () => {
  const { strike, waitUntil, names } = startRound({ x: -1.2, z: 0 });
  strike();
  waitUntil("HANGING");
  expect(names()).toEqual(["announcement", "blow", "slices"]);
});

test("a flag is heard when it is taken, and when it is at home", () => {
  const there = startRound({ x: flagX - 0.05, z: 1 });
  for (let count = 0; count < 8; count++) there.pass({ 1: { x: 1 } });
  expect(there.names()).toEqual(["flag"]);
  const back = startRound({ x: homeX + 0.05, z: 1, loot: 1 });
  for (let count = 0; count < 8; count++) back.pass({ 1: { x: -1 } });
  expect(back.names()).toEqual(["flag at home"]);
});

test("only those who run have feet", () => {
  const { hasSteps } = startRound().sounds;
  const canStep = (position: number) =>
    typeof hasSteps === "function" && hasSteps(position);
  expect([0, 1, 2, 3].map(canStep)).toEqual([false, true, true, true]);
});
