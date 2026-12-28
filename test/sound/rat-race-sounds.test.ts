import { expect, test } from "vitest";
import type { Moment } from "../../src/client/minigames/moment.ts";
import { createRatRaceSounds } from "../../src/client/minigames/rat-race/sounds.ts";
import { createRats } from "../../src/shared/minigames/rat-race.ts";
import type { Pawn } from "../../src/shared/movement.ts";
import { listenToGame } from "./listen-to-game.ts";

const rats = createRats(1, 4).map((rat) => ({ ...rat, velocityX: 6.5 }));

function open() {
  const sounds = createRatRaceSounds();
  return { sounds, show: listenToGame(sounds, rats) };
}
const change = (position: number, changes: Partial<Pawn>) =>
  rats.map((rat, index) => (index === position ? { ...rat, ...changes } : rat));
const ride = (madness: number, appetite: number, place = 0) => ({
  ride: { gauges: [madness, appetite], marks: [4, -1, place] },
});

test("every rat gallops on its own, unless it eats or flies", () => {
  const { show } = open();
  expect(show({ step: 1 }).loops).toHaveLength(4);
  const eating = show({ step: 2, pawns: change(1, ride(0, 30)) });
  expect(eating.loops.toSorted()).toEqual([
    "Rattenrennen feast",
    ...Array.from({ length: 3 }, () => "Rattenrennen gallop"),
  ]);
  const flying = show({ step: 3, pawns: change(0, { velocityY: 5, y: 1 }) });
  expect(flying.loops).toHaveLength(3);
});

test("bites, squeals, rubbish and the drain are heard once", () => {
  const { show } = open();
  show({ step: 1 });
  const bitten = change(2, { ...ride(40, 0), shoveCoolDownSteps: 66 });
  expect(show({ step: 2, pawns: bitten }).names).toEqual([
    "Rattenrennen squeal",
    "Rattenrennen bite",
  ]);
  expect(show({ step: 3, pawns: bitten }).names).toEqual([]);
  const crashed = change(2, { staggerSteps: 14 });
  expect(show({ step: 4, pawns: crashed }).names).toEqual([
    "Rattenrennen rubbish",
  ]);
  show({ step: 5, pawns: rats });
  const arrived = change(0, ride(0, 0, 1));
  expect(show({ step: 6, pawns: arrived }).names).toEqual([
    "Rattenrennen drain",
    "small splash",
  ]);
});

test("rats far away are not heard, and the others from where they are", () => {
  const { show, sounds } = open();
  const far = change(3, { x: 60 });
  expect(show({ step: 1, pawns: far }).loops).toHaveLength(3);
  const [own, other] = change(1, { x: 6 });
  if (!own || !other) throw new Error("There should be four of them");
  const now: Moment = {
    phase: "PLAYING",
    startsIn: 0,
    step: 1,
    seenStep: 1,
    pawns: [own, other],
    winners: [],
  };
  expect(sounds.findPan?.(own, now, 0)).toBe(0);
  expect(sounds.findPan?.(other, now, 0)).toBeGreaterThan(0.3);
});
