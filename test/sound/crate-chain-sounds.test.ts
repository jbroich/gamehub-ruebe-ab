import { expect, test } from "vitest";
import {
  fallSteps,
  listGoods,
} from "../../src/client/minigames/crate-chain/shown-chains.ts";
import { createCrateChainSounds } from "../../src/client/minigames/crate-chain/sounds.ts";
import {
  Chains,
  type GoodsKind,
  packPress,
} from "../../src/shared/minigames/crate-chain.ts";
import { listenToGame } from "./listen-to-game.ts";

const figureCount = 4;

/** Everybody in the first team catches with this error and throws at once. */
function playUntil(until: number, error = 0): Chains {
  const pressed: number[] = [];
  const read = () => ({ seed: 5, figureCount, presses: pressed });
  let chains = new Chains(read());
  for (let step = 1; step <= until; step++) {
    const [chain] = chains.stateAt(step - 1);
    const position = chain.hands.findIndex(({ holds }, place) => {
      const isReady = holds !== undefined && step === holds.readyAt;
      const isThere = chain.flights.some(
        ({ to, from, arrivesAt, caughtAt }) =>
          to === place &&
          from !== to &&
          caughtAt === undefined &&
          step === arrivesAt + error,
      );
      return isReady || (isThere && holds === undefined);
    });
    if (position < 0) continue;
    pressed.push(packPress({ step, position }));
    chains = new Chains(read());
  }
  return chains;
}

function listenTo(chains: Chains, until: number, own = -1) {
  const show = listenToGame(
    createCrateChainSounds(chains),
    chains.createPawns(),
    own,
  );
  const heard: { name: string; seenStep: number }[] = [];
  for (let seenStep = 1; seenStep <= until; seenStep++) {
    const { names } = show({ step: seenStep + 6, seenStep });
    heard.push(...names.map((name) => ({ name, seenStep })));
  }
  const stepsOf = (name: string) =>
    heard.filter((one) => one.name === name).map(({ seenStep }) => seenStep);
  return { heard, stepsOf };
}

const breakNames: Readonly<Record<GoodsKind, string>> = {
  CRATE: "Kistenkette crate breaks",
  MELON: "Kistenkette melon bursts",
  FISH: "Kistenkette fish flops",
};

test("whatever nobody catches is heard when it hits the ground", () => {
  const chains = new Chains({ seed: 5, figureCount, presses: [] });
  const { heard } = listenTo(chains, 300);
  const expected: { name: string; seenStep: number }[] = [];
  const broken = new Set<string>();
  for (let seenStep = 1; seenStep <= 300; seenStep++) {
    const clock = { step: seenStep + 6, seenStep };
    for (const { team, id, kind, isLost, age } of listGoods(
      chains,
      clock,
      -1,
    )) {
      if (!isLost || age <= fallSteps || broken.has(`${team} ${id}`)) continue;
      broken.add(`${team} ${id}`);
      expected.push({ name: breakNames[kind], seenStep });
    }
  }
  expect(expected.length).toBeGreaterThan(4);
  expect(heard).toEqual(expected);
});

test("an exact catch is brighter than any other one", () => {
  const exact = listenTo(playUntil(260), 240);
  expect(exact.stepsOf("Kistenkette exact catch").length).toBeGreaterThan(3);
  expect(exact.stepsOf("Kistenkette catch")).toEqual([]);
  const late = listenTo(playUntil(260, 3), 240);
  expect(late.stepsOf("Kistenkette catch").length).toBeGreaterThan(3);
  expect(late.stepsOf("Kistenkette exact catch")).toEqual([]);
});

test("every catch, throw and load is heard once, when it is shown", () => {
  const chains = playUntil(320);
  const { stepsOf } = listenTo(chains, 300);
  const loadedAt = [];
  for (let step = 1; step <= 300; step++) {
    const before = chains.stateAt(step - 1)[0].loaded.length;
    if (chains.stateAt(step)[0].loaded.length > before) loadedAt.push(step);
  }
  expect(loadedAt.length).toBeGreaterThan(1);
  expect(stepsOf("Kistenkette on the truck")).toEqual(loadedAt);
  // Everything on the truck was thrown by both of them.
  expect(stepsOf("shove").length).toBeGreaterThanOrEqual(2 * loadedAt.length);
});

test("the truck only leaves if somebody has won", () => {
  const chains = playUntil(1);
  const listen = (winners: number[]) =>
    listenToGame(
      createCrateChainSounds(chains),
      chains.createPawns(),
    )({
      phase: "RANKING",
      winners,
    }).names;
  expect(listen([0, 1])).toEqual(["Kistenkette truck"]);
  expect(listen([0, 1, 2, 3])).toEqual([]);
});
