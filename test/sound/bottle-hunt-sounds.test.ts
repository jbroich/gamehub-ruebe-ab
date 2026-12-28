import { expect, test } from "vitest";
import { createBottleHuntSounds } from "../../src/client/minigames/bottle-hunt/sounds.ts";
import {
  type BottleHuntDetails,
  bottleHunt,
  createBottleHuntPawns,
  type MachineState,
} from "../../src/shared/minigames/bottle-hunt.ts";
import type { Pawn } from "../../src/shared/movement.ts";
import { listenToGame } from "./listen-to-game.ts";

const idleMachine: MachineState = { streak: 0, tookAt: 0, kicksLeft: 0 };

function open() {
  let details: BottleHuntDetails = {
    figureCount: 4,
    bottles: [],
    points: [0, 0, 0, 0],
    machines: [idleMachine, idleMachine],
  };
  const pawns = createBottleHuntPawns(4);
  const show = listenToGame(
    createBottleHuntSounds(() => details),
    pawns,
  );
  let step = 100;
  const listen = (shown: Pawn[] = pawns) => {
    const { played } = show({ step: step++, pawns: shown });
    return played.map(({ name, options }) => ({
      name: name.replace("Pfandjagd ", ""),
      pitch: options.pitch ?? 1,
    }));
  };
  return {
    carry: (load: number, staggerSteps = 0) =>
      listen(
        pawns.map((pawn, at) =>
          at === 0 ? { ...pawn, load, staggerSteps } : pawn,
        ),
      ),
    learn(machine: Partial<MachineState>) {
      const [first = idleMachine, second = idleMachine] = details.machines;
      const machines = [{ ...first, ...machine }, second];
      details = { ...details, machines };
      return listen();
    },
  };
}

const namesOf = (heard: readonly { name: string }[]) =>
  heard.map(({ name }) => name);

test("the higher the tower, the higher it clinks, until it falls", () => {
  const { carry } = open();
  const [first] = carry(1);
  const [second] = carry(2);
  expect(first?.name).toBe("bottle");
  expect(second?.pitch).toBeGreaterThan(first?.pitch ?? Infinity);
  expect(carry(2)).toEqual([]);
  expect(namesOf(carry(1, 12))).toEqual(["tower falls"]);
});

test("feeding a machine breaks nothing", () => {
  const { carry } = open();
  carry(3);
  expect(carry(2)).toEqual([]);
});

test("a machine takes one bottle after the other, for more and more", () => {
  const { learn } = open();
  expect(learn({ customer: 0, tookAt: 117 })).toEqual([]);
  const paid = [1, 2, 3].map((streak) => learn({ streak, tookAt: 120 }));
  for (const heard of paid) {
    expect(namesOf(heard)).toEqual(["machine takes a bottle", "coin"]);
  }
  const pitches = paid.map(([, coin]) => coin?.pitch ?? 0);
  expect(pitches[2]).toBeGreaterThan(pitches[0] ?? Infinity);
  expect(learn({ customer: 1, streak: 0 })).toEqual([]);
});

test("a machine jams, gets kicked, and works again", () => {
  const { learn } = open();
  const { kicksNeeded } = bottleHunt;
  expect(namesOf(learn({ kicksLeft: kicksNeeded }))).toEqual(["jam"]);
  expect(learn({})).toEqual([]);
  expect(namesOf(learn({ kicksLeft: 1, kickedAt: 110 }))).toEqual(["kick"]);
  expect(namesOf(learn({ kicksLeft: 0, kickedAt: 115 }))).toEqual([
    "kick",
    "machine works again",
  ]);
});
