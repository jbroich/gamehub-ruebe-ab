import { expect, test } from "vitest";
import type { Moment } from "../src/client/minigames/moment.ts";
import { trayRide } from "../src/client/minigames/tray-ride/tray-ride.ts";
import { trayRide as server } from "../src/server/minigames/tray-ride.ts";
import { hazardKinds, iceRamp } from "../src/shared/minigames/ice-ramp.ts";
import { createTrays, readTray } from "../src/shared/minigames/tray-ride.ts";
import type { Pawn } from "../src/shared/movement.ts";
import { watchGame } from "./watch-game.ts";

const details = { seed: 1, figureCount: 4 };
const open = () => trayRide.start(details, 4);

function showAt(ways: readonly number[], changes: Partial<Pawn> = {}): Moment {
  const [first, ...others] = createTrays(details).map((pawn, position) => ({
    ...pawn,
    z: -(ways[position] ?? 0),
  }));
  return {
    phase: "PLAYING",
    startsIn: 0,
    step: 100,
    seenStep: 100,
    pawns: [{ ...(first as Pawn), ...changes }, ...others],
    winners: [],
  };
}
const ride = ({ place = 0, crash = 0 }) => ({
  ride: { gauges: [0], marks: [4, place, crash, 0, 0, 0] },
});

const tricks = ({ trick = 0, hasTurned = 0 }) => ({
  ride: { gauges: [0], marks: [4, 0, 0, 0, 0, 0, trick, hasTurned] },
});

test("the cards show who is first, second and so on", () => {
  const round = open();
  const read = (moment: Moment) =>
    moment.pawns.map(
      (_, position) => round.readScore?.(position, moment)?.text,
    );
  expect(read(showAt([0, 0, 0, 0]))).toEqual(["1.", "1.", "1.", "1."]);
  expect(read(showAt([9, 7, 5, 3]))).toEqual(["1.", "2.", "3.", "4."]);
  // By the rim of a tray is not enough, and nobody flickers.
  expect(read(showAt([9, 9.3, 5, 3]))).toEqual(["1.", "1.", "3.", "4."]);
  expect(read(showAt([9, 10, 5, 3]))).toEqual(["2.", "1.", "3.", "4."]);
  const arrived = showAt([200, 203, 5, 3], ride({ place: 1 }));
  expect(read(arrived)[0]).toBe("1.");
});

test("everything that happens to somebody is told once", () => {
  const round = open();
  const find = (changes: Partial<Pawn>) => {
    const [before, now] = [showAt([9]), showAt([9], changes)];
    expect(round.findHappenings?.(now, now)).toEqual([]);
    return round.findHappenings?.(now, before)[0];
  };
  const texts = hazardKinds.map(
    (_, index) =>
      find({ staggerSteps: 9, ...ride({ crash: index + 1 }) })?.text,
  );
  expect(texts).toEqual(["Klirr!", "Schinken!", "Rums!", "Lücke!"]);
  const rammed = { kind: "HIT", position: 0, by: 2 };
  expect(find({ staggerSteps: 9, shovedBy: 2 })).toMatchObject(rammed);
  const turned = showAt([9], tricks({ hasTurned: 1 }));
  expect(round.findHappenings?.(showAt([9]), turned)).toMatchObject([
    { kind: "TAKE", position: 0, text: "Schwung!" },
  ]);
  const turning = showAt([9], tricks({ trick: 3 }));
  const wobbling = showAt([9], { staggerSteps: 16 });
  expect(round.findHappenings?.(wobbling, turning)).toMatchObject([
    { kind: "LOSE", position: 0, text: "Verdreht!" },
  ]);
  const arrived = { kind: "BRING", position: 0, text: "2. Platz" };
  expect(find(ride({ place: 2 }))).toEqual(arrived);
});

test("everybody hears about it once the first one is down", () => {
  const names = ["Knarz", "Zunder", "Baron", "Splitter"];
  const round = open();
  expect(round.tellNews?.(showAt([9, 7, 5, 3]), names)).toBe("");
  const end = showAt([iceRamp.length + 1], ride({ place: 1 }));
  expect(round.tellNews?.(end, names)).toBe("Knarz ist unten. Beeilung!");
  expect(round.readMeter(end).value).toBe("0 m");
});

test.each([3, 6])("whoever wins also has the best number (%i)", (count) => {
  for (const seed of [1, 2, 3]) {
    const game = watchGame(server, trayRide, { figureCount: count, seed });
    const [winner = -1] = game.ranking[0] ?? [];
    expect(game.scores[winner]?.text).toBe("1.");
    const values = game.scores.map((score) => score?.value ?? -Infinity);
    expect(Math.max(...values)).toBe(values[winner]);
    const crashed = game.states.some((pawns) =>
      pawns.some((pawn) => readTray(pawn).crash),
    );
    expect(crashed).toBe(true);
    expect(game.happenings.some(({ kind }) => kind === "HIT")).toBe(true);
  }
});
