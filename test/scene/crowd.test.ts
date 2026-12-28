import { Vector3 } from "three";
import { expect, test } from "vitest";
import { readMood } from "../../src/client/scene/board/audience.ts";
import type { Cue, Director } from "../../src/client/scene/board/director.ts";
import { Crowd } from "../../src/client/scene/district/crowd.ts";

const place = new Vector3(0, 0, 4);

/** The highest of everybody close to a place, over two seconds */
function measureJump(crowd: Crowd): number {
  let highest = 0;
  for (let frame = 0; frame < 40; frame++) {
    crowd.advance(0.05);
    for (const { neighbor, place: feet } of crowd.residents) {
      if (neighbor.job === "SLEEP" || feet.distanceTo(place) > 9) continue;
      highest = Math.max(highest, feet.y - neighbor.at[1]);
    }
  }
  return highest;
}

test("the neighbors stay on the ground until something happens", () => {
  const crowd = new Crowd();
  expect(measureJump(crowd)).toBeLessThan(0.1);
  crowd.mood = { fright: { place, strength: 1 } };
  expect(measureJump(crowd)).toBeGreaterThan(0.3);
  crowd.mood = {};
  expect(measureJump(crowd)).toBeLessThan(0.1);
  crowd.mood = { isCheering: true };
  expect(measureJump(crowd)).toBeGreaterThan(0.2);
});

test("a trap at the other end of the map frightens nobody here", () => {
  const crowd = new Crowd();
  const farAway = new Vector3(-24, 0, 16);
  crowd.mood = { fright: { place: farAway, strength: 1 } };
  expect(measureJump(crowd)).toBeLessThan(0.1);
});

const positionOf = (figure: number) => new Vector3(figure, 0, 0);

function createDirector(events: readonly Cue["event"][], progress = 0) {
  const running = events.map((event) => ({ event }) as Cue);
  const director: Pick<Director, "turn" | "running" | "progressOf"> = {
    turn: { figure: 2, stepsLeft: 0 },
    running,
    progressOf: () => progress,
  };
  return director;
}

test("they look at whoever acts, and at whoever falls into a trap", () => {
  const calm = readMood(createDirector([]), false, positionOf);
  expect(calm).toEqual({ gaze: new Vector3(2, 0, 0), isCheering: false });
  const trap = { type: "TRAPPED", figure: 1, from: 6, to: 0 } as const;
  const { fright } = readMood(createDirector([trap]), false, positionOf);
  expect(fright).toEqual({ place: new Vector3(1, 0, 0), strength: 1 });
  const later = readMood(createDirector([trap], 0.9), false, positionOf);
  expect(later.fright).toBeUndefined();
});

test("they cheer once the last thing has happened", () => {
  const trap = { type: "TRAPPED", figure: 1, from: 6, to: 0 } as const;
  const read = (events: readonly Cue["event"][]) =>
    readMood(createDirector(events), true, positionOf).isCheering;
  expect(read([trap])).toBe(false);
  expect(read([])).toBe(true);
});
