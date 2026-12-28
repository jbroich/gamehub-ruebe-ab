import { describe, expect, test } from "vitest";
import { Room, type Controls } from "../src/server/room.ts";
import type { Snapshot } from "../src/shared/messages.ts";
import {
  createPawn,
  idle,
  movePawns,
  stepMs,
  type Input,
  type MovePawns,
} from "../src/shared/movement.ts";

const move: MovePawns = (pawns, inputs) =>
  movePawns(pawns, inputs, { halfWidth: 50, halfDepth: 50, edge: "WALL" });
const right: Input = { ...idle, x: 1 };

/** Everybody runs in a lane of their own. */
function openRoom(playerIds = ["Mia", "Jonas"]) {
  const pawns = playerIds.map((_, lane) => createPawn(0, 3 * lane));
  const room = new Room({ playerIds, pawns, move, now: 0 });
  const steer = (controls: Controls, step: number, input: Partial<Input>) =>
    controls.receive({ ...idle, ...input, step, seenStep: step });
  return {
    room,
    steer,
    /** Lets so many steps pass. */
    pass: (steps: number) => {
      // Half a step later, so that rounding does not matter.
      room.advance((room.step + steps + 0.5) * stepMs);
    },
    pawnOf: (playerId: string) => {
      const pawn = room.pawns[playerIds.indexOf(playerId)];
      if (!pawn) throw new Error(`${playerId} has no pawn`);
      return pawn;
    },
  };
}

test("time decides how many steps there are", () => {
  const { room } = openRoom();
  room.advance(1000);
  expect(room.step).toBe(30);
  room.advance(1010);
  expect(room.step).toBe(30);
  // The process was stopped for a minute.
  room.advance(61_000);
  expect(room.step).toBe(60);
  room.advance(62_000);
  expect(room.step).toBe(90);
});

describe("inputs", () => {
  test("count for the step they were meant for, in order", () => {
    const { room, steer, pass } = openRoom();
    const mia = room.open("Mia");
    const inputs = [right, { ...idle, z: 1 }, idle, { ...idle, jump: true }];
    inputs.forEach((input, index) => steer(mia, index + 1, input));
    let expected = room.pawns;
    for (const input of inputs) {
      pass(1);
      expected = move(expected, [input], 0);
      expect(room.pawns).toEqual(expected);
    }
  });

  test("a page with a fast clock gets no further than the others", () => {
    const { room, steer, pass, pawnOf } = openRoom();
    const mia = room.open("Mia");
    const jonas = room.open("Jonas");
    for (let step = 1; step <= 60; step++) {
      steer(mia, step, right);
      steer(jonas, 2 * step - 1, right);
      steer(jonas, 2 * step, right);
      pass(1);
    }
    expect(pawnOf("Mia").x).toBeGreaterThan(9);
    expect(pawnOf("Jonas").x).toBe(pawnOf("Mia").x);
  });

  test("nobody can decide twice, afterwards or far ahead", () => {
    const { room, steer, pass, pawnOf } = openRoom();
    const mia = room.open("Mia");
    pass(10);
    steer(mia, 11, idle);
    steer(mia, 11, right);
    steer(mia, 5, right);
    steer(mia, 100, right);
    pass(30);
    expect(pawnOf("Mia")).toEqual(createPawn(0, 0));
    // The one far ahead must not block the next ones.
    steer(mia, 41, right);
    pass(1);
    expect(pawnOf("Mia").velocityX).toBeGreaterThan(0);
  });

  test("a late one is replaced by the one before, but not for long", () => {
    const { room, steer, pass, pawnOf } = openRoom();
    const mia = room.open("Mia");
    for (let step = 1; step <= 10; step++) steer(mia, step, right);
    pass(15);
    expect(pawnOf("Mia").velocityX).toBe(5);
    pass(15);
    expect(pawnOf("Mia").velocityX).toBe(0);
  });

  test("a short press counts even if it arrives late", () => {
    const { room, steer, pass, pawnOf } = openRoom();
    const mia = room.open("Mia");
    pass(10);
    steer(mia, 6, { jump: true });
    steer(mia, 7, idle);
    pass(1);
    expect(pawnOf("Mia").y).toBeGreaterThan(0);
  });

  test("a shove reaches whoever was visible, but not long ago", () => {
    for (const [delay, isHit] of [
      [10, true],
      [40, false],
    ] as const) {
      const { room, steer, pass, pawnOf } = openRoom();
      const mia = room.open("Mia");
      const jonas = room.open("Jonas");
      const isInReach = () => pawnOf("Jonas").z < 1.8;
      for (let step = 1; !isInReach(); step++) {
        steer(jonas, step, { z: -1 });
        pass(1);
      }
      const seenStep = room.step;
      for (let step = seenStep + 1; step <= seenStep + delay; step++) {
        steer(jonas, step, { z: 1 });
        pass(1);
      }
      expect(isInReach()).toBe(false);
      mia.receive({ ...idle, shove: true, step: room.step + 1, seenStep });
      pass(1);
      expect(pawnOf("Jonas").staggerSteps > 0).toBe(isHit);
    }
  });
});

test("the rules hear what a page saw, also if it arrives late", () => {
  const seen: (number | undefined)[] = [];
  const room = new Room({
    playerIds: ["Mia", "Jonas"],
    pawns: [createPawn(0, 0), createPawn(3, 0)],
    move: (pawns, inputs, step) => {
      seen.push(inputs[0]?.seenStep);
      return move(pawns, inputs, step);
    },
    now: 0,
  });
  const mia = room.open("Mia");
  const pass = (steps: number) =>
    room.advance((room.step + steps + 0.5) * stepMs);
  const send = (step: number, input: Partial<Input> = {}) =>
    mia.receive({ ...idle, ...input, step, seenStep: step - 2.5 });
  send(3);
  pass(3);
  // Three steps arrive at once, and the key went down during the first of them.
  send(4, { shove: true });
  send(5, { shove: true });
  send(6);
  pass(1);
  expect(seen).toEqual([0, 0, 0, 1.5]);
  pass(20);
  // Whoever is gone sees nothing.
  expect(seen.at(-1)).toBeUndefined();
});

test("no press of a direction gets lost, even if it arrives late", () => {
  const heard: Input[] = [];
  const room = new Room({
    playerIds: ["Mia"],
    pawns: [createPawn(0, 0)],
    move: (pawns, inputs) => {
      heard.push(inputs[0] ?? idle);
      return [...pawns];
    },
    now: 0,
  });
  const mia = room.open("Mia");
  const pass = (steps: number) =>
    room.advance((room.step + steps + 0.5) * stepMs);
  const send = (step: number, input: Partial<Input> = {}) =>
    mia.receive({ ...idle, ...input, step, seenStep: step });
  pass(3);
  // Mia tapped to the left while nothing got through.
  send(1);
  send(2, { x: -1 });
  send(3);
  send(4);
  pass(1);
  expect(heard.at(-1)).toMatchObject({ x: 0 });
  expect(heard.at(-1)?.missed?.map(({ x }) => x)).toEqual([0, -1, 0]);
  // Whatever comes in time has nothing to make up for.
  send(5, { x: 1 });
  pass(1);
  expect(heard.at(-1)).toMatchObject({ x: 1 });
  expect(heard.at(-1)).not.toHaveProperty("missed");
});

describe("a player", () => {
  test("stands still without a connection", () => {
    const { room, steer, pass, pawnOf } = openRoom();
    const mia = room.open("Mia");
    for (let step = 1; step <= 30; step++) steer(mia, step, right);
    pass(10);
    mia.close();
    pass(6);
    expect(pawnOf("Mia").velocityX).toBe(0);
  });

  test("steers with the page that was opened last", () => {
    const { room, steer, pass, pawnOf } = openRoom();
    const former = room.open("Mia");
    const newest = room.open("Mia");
    const steerBoth = () => {
      steer(former, room.step + 1, { x: -1 });
      steer(newest, room.step + 1, { x: 1 });
      pass(1);
    };
    steerBoth();
    expect(pawnOf("Mia").velocityX).toBeGreaterThan(0);
    newest.close();
    steerBoth();
    steerBoth();
    expect(pawnOf("Mia").velocityX).toBeLessThan(0);
  });
});

test("a bot takes over from a player, and the other way around", () => {
  const { room, steer, pass, pawnOf } = openRoom();
  const mia = room.open("Mia");
  const seen: number[] = [];
  // Everybody keeps the key down, no matter whether it counts.
  const passSteps = (count: number) => {
    for (; count > 0; count--) {
      steer(mia, room.step + 1, right);
      pass(1);
    }
  };
  passSteps(10);
  room.setAutopilot(0, (pawns, step) => {
    seen.push(step);
    expect(pawns).toBe(room.pawns);
    return { ...idle, x: -1 };
  });
  passSteps(10);
  expect(seen).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
  expect(pawnOf("Mia").velocityX).toBe(-5);
  expect(pawnOf("Jonas").velocityX).toBe(0);
  room.setAutopilot(0, undefined);
  passSteps(10);
  expect(pawnOf("Mia").velocityX).toBe(5);
});

describe("snapshots", () => {
  test("are taken once after every step", () => {
    const { room, pass } = openRoom();
    const mia = room.open("Mia");
    const steps: number[] = [];
    for (let step = 0; step < 30; step++) {
      for (const snapshot of [mia.takeSnapshot(), mia.takeSnapshot()]) {
        if (snapshot) steps.push(snapshot.step);
      }
      pass(1);
    }
    expect(steps).toEqual(Array.from({ length: 30 }, (_, step) => step));
  });

  test("tell a page which of its inputs was the latest", () => {
    const { room, steer, pass } = openRoom();
    const mia = room.open("Mia");
    const arrivals: Snapshot["arrival"][] = [];
    const takeArrival = () => arrivals.push(mia.takeSnapshot()?.arrival);
    takeArrival();
    steer(mia, 4, right);
    pass(1);
    steer(mia, 5, right);
    pass(3);
    steer(mia, 6, right);
    pass(1);
    takeArrival();
    pass(2);
    takeArrival();
    expect(arrivals).toEqual([undefined, { input: 6, step: 4 }, undefined]);
  });
});
