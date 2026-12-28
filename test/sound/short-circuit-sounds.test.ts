import { expect, test } from "vitest";
import { Floor } from "../../src/client/minigames/short-circuit/floor.ts";
import { createShortCircuitSounds } from "../../src/client/minigames/short-circuit/sounds.ts";
import {
  createWaitingPawns,
  findSchedule,
  floorHalfWidth,
} from "../../src/shared/minigames/short-circuit.ts";
import { listenToGame } from "./listen-to-game.ts";

const places = [0, 1, 2, 3];
const round = { number: 0, startsAt: 24, endsAt: 276 };
const { darkAt, opensAt } = findSchedule(round);
const pawns = createWaitingPawns(places);

function open(live: readonly number[]) {
  const floor = new Floor({ places, round });
  const show = listenToGame(createShortCircuitSounds(floor), pawns);
  /** The server tells which plates are live as soon as they light up. */
  const lightUp = () => floor.update({ places, round, live });
  return { floor, show, lightUp };
}

/** Everything that is heard until the barrier opens. */
function listenTo(live: readonly number[]) {
  const { show, lightUp } = open(live);
  const heard: unknown[] = [];
  for (let step = 1; step <= opensAt + 20; step++) {
    if (step === round.startsAt) lightUp();
    heard.push(show({ step }));
  }
  return heard;
}

test("the plates hum as long as they are to be seen, and not longer", () => {
  const { show, lightUp } = open([3, 8]);
  lightUp();
  const { names, loops } = show({ step: 40, seenStep: round.startsAt + 1 });
  expect(names).toContain("Kurzschluss lights on");
  expect(loops).toContain("Kurzschluss live plates");
  expect(show({ seenStep: darkAt - 1 }).loops).toContain(
    "Kurzschluss live plates",
  );
  const dark = show({ seenStep: darkAt });
  expect(dark.names).toEqual(["Kurzschluss lights out"]);
  expect(dark.loops).toEqual(["Kurzschluss cellar"]);
});

test("nobody can hear which plates are live", () => {
  expect(listenTo([0, 5, 10, 15, 6])).toEqual(listenTo([4, 9, 14, 19, 13]));
});

test("the clock only ticks for whoever still has a way to go", () => {
  const { show } = open([]);
  const late = { step: round.endsAt - 30, seenStep: round.endsAt - 36 };
  show({ step: round.endsAt - 32 });
  expect(show(late).names).toEqual(["clock"]);
  const across = pawns.map((pawn) => ({ ...pawn, x: floorHalfWidth + 1 }));
  const other = open([]);
  other.show({ step: round.endsAt - 32, pawns: across });
  expect(other.show({ ...late, pawns: across }).names).toEqual([]);
});

test("whoever gets a shock can be heard, and so does everybody at the end", () => {
  const { show } = open([]);
  show({ step: round.endsAt - 5, seenStep: round.endsAt - 5 });
  const out = pawns.map((pawn, position) =>
    position === 2 ? { ...pawn, y: -0.1 } : pawn,
  );
  const { names } = show({
    step: round.endsAt + 6,
    seenStep: round.endsAt,
    pawns: out,
  });
  expect(names).toEqual(["Kurzschluss shock", "Kurzschluss surge"]);
});
