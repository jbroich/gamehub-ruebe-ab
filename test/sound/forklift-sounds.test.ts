import { expect, test } from "vitest";
import { createForkliftSounds } from "../../src/client/minigames/forklift/sounds.ts";
import {
  CrateYard,
  createForkliftPawns,
  type ForkliftDetails,
} from "../../src/shared/minigames/forklift.ts";
import type { Pawn } from "../../src/shared/movement.ts";
import { listenToGame } from "./listen-to-game.ts";

const details: ForkliftDetails = {
  crews: [
    [0, 1, 2],
    [3, 4, 5],
  ],
};
const pawns = createForkliftPawns(details);

function open() {
  const sounds = createForkliftSounds(new CrateYard(details));
  return { sounds, show: listenToGame(sounds, pawns) };
}

/** Everybody as before, but the first driver and what they carry changes. */
function change(
  changes: Partial<Pawn>,
  changeRide: (gauges: number[], marks: number[]) => void = () => {},
): Pawn[] {
  return pawns.map((pawn, position) => {
    if (position > 0) return pawn;
    const gauges = [...(pawn.ride?.gauges ?? [])];
    const marks = [...(pawn.ride?.marks ?? [])];
    changeRide(gauges, marks);
    return { ...pawn, ...changes, ride: { gauges, marks } };
  });
}

const [firstCrate = 0] = pawns[0]?.ride?.marks.slice(2) ?? [];

test("both motors run, and whoever drives backwards beeps", () => {
  const { show } = open();
  const motor = "Staplerfahrer motor";
  expect(show({ step: 1 }).loops).toEqual([motor, motor]);
  const { facingX = 0, facingZ = 0 } = pawns[0] ?? {};
  const back = change({ velocityX: -2 * facingX, velocityZ: -2 * facingZ });
  expect(show({ step: 2, pawns: back }).loops).toContain(
    "Staplerfahrer reverse",
  );
});

test("the fork is heard while it moves", () => {
  const { show } = open();
  show({ step: 1 });
  const raised = change({}, (gauges) => {
    gauges[0] = (gauges[0] ?? 0) + 0.1;
  });
  const fork = "Staplerfahrer fork";
  expect(show({ step: 2, pawns: raised }).loops).toContain(fork);
  expect(show({ step: 3, pawns: raised }).loops).not.toContain(fork);
});

test("a crate is heard when it goes up and when it comes down", () => {
  const { show } = open();
  show({ step: 1 });
  const loaded = change({}, (_, marks) => {
    marks[1] = 0;
    marks[2] = -1;
  });
  expect(show({ step: 2, pawns: loaded }).names).toContain(
    "Staplerfahrer crate lifted",
  );
  expect(show({ step: 3, pawns: loaded }).names).toEqual([]);
  const dropped = change({}, (_, marks) => {
    marks[2] = firstCrate;
  });
  expect(show({ step: 4, pawns: dropped }).names).toContain("crate lands");
});

test("only whoever is on foot walks", () => {
  const { hasSteps } = open().sounds;
  if (typeof hasSteps !== "function") throw new Error("It depends on the role");
  expect([0, 1, 2, 3, 4, 5].filter(hasSteps)).toEqual([2, 5]);
});
