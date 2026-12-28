import { describe, expect, test } from "vitest";
import type { Moment } from "../../src/client/minigames/moment.ts";
import { createShredderSounds } from "../../src/client/minigames/shredder/sounds.ts";
import {
  Belt,
  createShredderPawns,
  shredder,
} from "../../src/shared/minigames/shredder.ts";
import { idle, stepsPerSecond } from "../../src/shared/movement.ts";
import { FakeSpeaker } from "./fake-audio.ts";

const seed = 7;
const figureCount = 4;

/** Everybody just stands on the belt, until it is over for all but one. */
function listen({ stopsAt = Infinity, frames = 2 } = {}) {
  const belt = new Belt(seed, figureCount);
  belt.stopsAt = stopsAt;
  const sounds = createShredderSounds(belt);
  const speaker = new FakeSpeaker();
  let pawns = createShredderPawns(seed, figureCount);
  let before: Moment = {
    phase: "PLAYING",
    startsIn: 0,
    step: 0,
    seenStep: 0,
    pawns,
    winners: [],
  };
  const heard: { step: number; name: string; pan: number }[] = [];
  const belts: { step: number; pitch: number }[] = [];
  for (let step = 1; step <= 12 * stepsPerSecond; step++) {
    const isAlone = pawns.filter(({ y }) => y >= 0).length <= 1;
    // Whoever is left runs for their life.
    const inputs = pawns.map(() => (isAlone ? { ...idle, z: 1 } : idle));
    pawns = belt.move(pawns, inputs, step);
    for (let frame = 1; frame <= frames; frame++) {
      const time = step - 1 + frame / frames;
      const now = { ...before, step: time, seenStep: time, pawns };
      sounds.play(speaker, { now, before, own: 0 });
      before = now;
      for (const { name, options } of speaker.played.splice(0)) {
        heard.push({ step: time, name, pan: options.pan ?? 0 });
      }
      for (const { name, options } of speaker.kept.splice(0)) {
        if (name !== "Häcksler belt") continue;
        belts.push({ step: time, pitch: options.pitch ?? 0 });
      }
    }
  }
  const find = (name: string) => heard.filter((one) => one.name === name);
  return { belt, find, belts, pawns, sounds };
}

test("the belt can be heard as long as it runs, and gets faster", () => {
  const { belts, find } = listen({ stopsAt: 200 });
  expect(belts[0]?.step).toBeLessThan(1);
  expect(belts.at(-1)?.step).toBeLessThan(200);
  expect(belts.at(-1)?.pitch).toBeGreaterThan(1.2 * (belts[0]?.pitch ?? 0));
  expect(find("Häcksler stops").map(({ step }) => step)).toEqual([200]);
});

describe("everything on the belt", () => {
  test("arrives when the picture can show it, and not before", () => {
    const { belt, find } = listen();
    const arrivals = [
      ...find("Häcksler crate arrives"),
      ...find("Häcksler barrel arrives"),
    ];
    expect(arrivals.length).toBeGreaterThan(3);
    for (const { step, pan } of arrivals) {
      const item = belt
        .itemsAt(step)
        .find(({ z, x }) => z > shredder.entryZ - 0.4 && x * pan >= 0);
      expect(item).toBeDefined();
      expect(Math.sign(pan)).toBe(Math.sign(item?.x ?? 0));
    }
  });

  test("is crushed once, however many frames there are", () => {
    const name = "Häcksler crate is crushed";
    const few = listen({ frames: 1 }).find(name);
    expect(few.length).toBeGreaterThan(1);
    expect(listen({ frames: 4 }).find(name)).toHaveLength(few.length);
  });
});

test("everybody the blades get turns into salad once", () => {
  const { find, pawns } = listen();
  const lost = pawns.filter(({ y }) => y < 0).length;
  expect(lost).toBeGreaterThan(1);
  expect(find("Häcksler makes salad")).toHaveLength(lost);
});
