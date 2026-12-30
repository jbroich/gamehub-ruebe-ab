import { expect, test } from "vitest";
import { createTrayRideSounds } from "../../src/client/minigames/tray-ride/sounds.ts";
import { createTrays, TrayRun } from "../../src/shared/minigames/tray-ride.ts";
import type { Pawn } from "../../src/shared/movement.ts";
import { listenToGame } from "./listen-to-game.ts";

const details = { seed: 1, figureCount: 4 };
const trays = createTrays(details).map((tray) => ({
  ...tray,
  velocityZ: -7.2,
}));
const open = () =>
  listenToGame(createTrayRideSounds(new TrayRun(details)), trays);
const change = (position: number, changes: Partial<Pawn>) =>
  trays.map((tray, index) =>
    index === position ? { ...tray, ...changes } : tray,
  );
const ride = ({ place = 0, crash = 0 }) => ({
  ride: { gauges: [0], marks: [4, place, crash, 0, 0, 0] },
});

test("every tray hisses on its own, unless it flies or stands", () => {
  const show = open();
  expect(show({ step: 1 }).loops).toHaveLength(4);
  const flying = show({ step: 2, pawns: change(0, { velocityY: 3 }) });
  expect(flying.loops).toHaveLength(3);
  const standing = show({ step: 3, pawns: change(1, { velocityZ: 0 }) });
  expect(standing.loops).toHaveLength(3);
});

test.each([
  [1, "Schlittenfahrt ice"],
  [2, "Schlittenfahrt ham"],
  [3, "Schlittenfahrt forklift"],
  [4, "Schlittenfahrt gap"],
])("whatever somebody hits sounds like it (%i)", (crash, name) => {
  const show = open();
  show({ step: 1 });
  const crashed = change(2, { staggerSteps: 20, ...ride({ crash }) });
  expect(show({ step: 2, pawns: crashed }).names).toEqual([name]);
  expect(show({ step: 3, pawns: crashed }).names).toEqual([]);
});

test("a turn and the wind after it are heard once", () => {
  const show = open();
  show({ step: 1 });
  const marks = [4, 0, 0, 0, 0, 0, 13, 0];
  const turning = change(1, {
    velocityY: 3,
    ride: { gauges: [0], marks },
  });
  expect(show({ step: 2, pawns: turning }).names).toEqual([
    "Schlittenfahrt lunge",
  ]);
  const rushing = (boost: number) =>
    change(1, {
      velocityY: 3,
      ride: { gauges: [boost], marks: marks.with(6, 0) },
    });
  expect(show({ step: 3, pawns: rushing(28) }).names).toEqual([
    "Schlittenfahrt rush",
  ]);
  // On bare ice, it begins again and again.
  show({ step: 4, pawns: rushing(27) });
  expect(show({ step: 5, pawns: rushing(28) }).names).toEqual([]);
});

test("ramming, landing and the boxes are heard once", () => {
  const show = open();
  show({ step: 1 });
  const rammed = change(2, { staggerSteps: 18, shovedBy: 1 });
  expect(show({ step: 2, pawns: rammed }).names).toEqual([
    "Schlittenfahrt ram",
  ]);
  show({ step: 3, pawns: change(3, { velocityY: -4 }) });
  expect(show({ step: 4, pawns: trays }).names).toEqual([
    "Schlittenfahrt landing",
  ]);
  const stopped = change(0, { velocityZ: -2, ...ride({ place: 1 }) });
  expect(show({ step: 5, pawns: stopped }).names).toEqual([
    "Schlittenfahrt boxes",
  ]);
  expect(show({ step: 6, pawns: stopped }).names).toEqual([]);
});
