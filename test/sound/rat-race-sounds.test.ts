import { expect, test } from "vitest";
import type { Moment } from "../../src/client/minigames/moment.ts";
import { createRatRaceSounds } from "../../src/client/minigames/rat-race/sounds.ts";
import { createRats, Yard } from "../../src/shared/minigames/rat-race.ts";
import type { Pawn } from "../../src/shared/movement.ts";
import { listenToGame } from "./listen-to-game.ts";

const rats = createRats(1, 4).map((rat) => ({ ...rat, velocityX: 6.5 }));
const yard = new Yard(1, 4);

function open() {
  const sounds = createRatRaceSounds(yard);
  return { sounds, show: listenToGame(sounds, rats) };
}
const change = (position: number, changes: Partial<Pawn>) =>
  rats.map((rat, index) => (index === position ? { ...rat, ...changes } : rat));
const ride = ({ broken = -1, eaten = -1, place = 0 }) => ({
  ride: { gauges: [0], marks: [4, 0, broken, eaten, place, 0, 0] },
});

test("every rat gallops on its own, unless it flies or stumbles", () => {
  const { show } = open();
  expect(show({ step: 1 }).loops).toHaveLength(4);
  const flying = show({ step: 2, pawns: change(0, { velocityY: 5, y: 1 }) });
  expect(flying.loops).toHaveLength(3);
  const dizzy = show({ step: 3, pawns: change(0, { staggerSteps: 5 }) });
  expect(dizzy.loops).toHaveLength(3);
});

test("bites, squeals, cheese and the drain are heard once", () => {
  const { show } = open();
  show({ step: 1 });
  const bitten = change(2, {
    staggerSteps: 10,
    shovedBy: 1,
    shoveCoolDownSteps: 60,
  });
  expect(show({ step: 2, pawns: bitten }).names).toEqual([
    "Rattenrennen squeal",
    "Rattenrennen bite",
  ]);
  expect(show({ step: 3, pawns: bitten }).names).toEqual([]);
  show({ step: 4, pawns: rats });
  const fed = change(2, ride({ eaten: 900 }));
  expect(show({ step: 5, pawns: fed }).names).toEqual(["Rattenrennen feast"]);
  const arrived = change(0, ride({ place: 1 }));
  expect(show({ step: 6, pawns: arrived }).names).toEqual([
    "Rattenrennen drain",
    "small splash",
  ]);
});

test.each([
  ["BIN", "Rattenrennen bin"],
  ["SACK", "Rattenrennen sack"],
  ["FENCE", "Rattenrennen fence"],
] as const)("running into a %s sounds like one", (kind, name) => {
  const { show } = open();
  show({ step: 1 });
  const { id: broken } = yard.rubbish.find((one) => one.kind === kind) ?? {};
  const crashed = change(2, { staggerSteps: 12, ...ride({ broken }) });
  expect(show({ step: 2, pawns: crashed }).names).toEqual([name]);
  expect(show({ step: 3, pawns: crashed }).names).toEqual([]);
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
