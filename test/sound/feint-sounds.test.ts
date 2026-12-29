import { expect, test } from "vitest";
import { sceneSpeed } from "../../src/client/minigames/feint/choreography.ts";
import { FeintWatch } from "../../src/client/minigames/feint/feint-watch.ts";
import { createFeintSounds } from "../../src/client/minigames/feint/sounds.ts";
import {
  createFeintPawns,
  type FeintDetails,
  type FeintExchange,
  type FeintMove,
} from "../../src/shared/minigames/feint.ts";
import { stepsPerSecond } from "../../src/shared/movement.ts";
import { listenToGame } from "./listen-to-game.ts";

const quiet: FeintDetails = {
  opensAt: 10,
  closesAt: 82,
  hasChosen: [false, false],
  log: [],
};

function open(own = 0) {
  const watch = new FeintWatch(quiet);
  const show = listenToGame(createFeintSounds(watch), createFeintPawns(), own);
  return { watch, show };
}

/** Everything that is heard during one exchange. */
function listenTo(exchange: Omit<FeintExchange, "step">) {
  const { watch, show } = open();
  show({ step: 60, seenStep: 60 });
  watch.details = { ...quiet, opensAt: 140, log: [{ step: 61, ...exchange }] };
  const heard: { name: string; seconds: number }[] = [];
  for (let frame = 0; frame < 120; frame++) {
    const seenStep = 61 + frame / 2;
    const { names } = show({ step: seenStep, seenStep });
    const seconds = frame / 2 / stepsPerSecond;
    heard.push(...names.map((name) => ({ name, seconds })));
  }
  return heard;
}

test("a blow is heard when it lands, and every tooth after it", () => {
  const heard = listenTo({ moves: ["STRIKE", "FEINT"], losses: [0, 2] });
  expect(heard.map(({ name }) => name)).toEqual([
    "Finte punch",
    "Finte tooth",
    "Finte tooth",
  ]);
  expect(heard[0]?.seconds).toBeGreaterThan(0.36 / sceneSpeed - 0.01);
  expect(heard[0]?.seconds).toBeLessThan(0.36 / sceneSpeed + 0.04);
});

test("a block comes before the answer to it", () => {
  const heard = listenTo({ moves: ["BLOCK", "STRIKE"], losses: [0, 1] });
  expect(heard.map(({ name }) => name)).toEqual([
    "Finte block",
    "Finte punch",
    "Finte tooth",
  ]);
});

test("if nobody hits anybody, there is only a shrug", () => {
  const heard = listenTo({ moves: ["BLOCK", "BLOCK"], losses: [0, 0] });
  expect(heard.map(({ name }) => name)).toEqual(["shrug"]);
});

test("nobody can hear what somebody has chosen", () => {
  const listenToChoice = (choice: FeintMove) => {
    const { watch, show } = open();
    show({ step: 20 });
    watch.details = { ...quiet, hasChosen: [true, false] };
    watch.privateDetails = { choice };
    return [21, 22, 40, 70].map((step) => show({ step }));
  };
  const strike = listenToChoice("STRIKE");
  expect(strike[0]?.names).toEqual(["Finte chosen"]);
  expect(listenToChoice("BLOCK")).toEqual(strike);
  expect(listenToChoice("FEINT")).toEqual(strike);
});

test("the clock only ticks for whoever has not decided yet", () => {
  const listenToClock = (own: number) => {
    const { watch, show } = open(own);
    show({ step: 11 });
    watch.details = { ...quiet, hasChosen: [true, false] };
    show({ step: 12 });
    const names: string[] = [];
    for (let step = 13; step < 160; step++) names.push(...show({ step }).names);
    return names;
  };
  expect(listenToClock(0)).toEqual([]);
  expect(listenToClock(1)).toEqual(["clock", "clock"]);
  expect(listenToClock(-1)).toEqual([]);
});
