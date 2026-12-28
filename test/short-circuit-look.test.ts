import { describe, expect, test } from "vitest";
import type { Moment } from "../src/client/minigames/moment.ts";
import { Floor } from "../src/client/minigames/short-circuit/floor.ts";
import { shortCircuit } from "../src/client/minigames/short-circuit/short-circuit.ts";
import {
  findSchedule,
  floorHalfWidth,
  type ShortCircuitDetails,
} from "../src/shared/minigames/short-circuit.ts";
import { createPawn } from "../src/shared/movement.ts";

const round = { number: 0, startsAt: 24, endsAt: 200 };
const details: ShortCircuitDetails = { places: [0, 1, 2], round };
const { darkAt, opensAt } = findSchedule(round);

describe("the floor on a page", () => {
  test("shows the live plates in the time in which the others are shown", () => {
    const floor = new Floor(details);
    floor.update({ ...details, live: [3, 7] });
    expect(floor.litAt(23)).toEqual(new Set());
    expect(floor.litAt(24)).toEqual(new Set([3, 7]));
    // The server already keeps them for itself again.
    floor.update(details);
    expect(floor.litAt(darkAt - 0.5)).toEqual(new Set([3, 7]));
  });

  test("forgets them as soon as they are dark", () => {
    const floor = new Floor({ ...details, live: [3, 7] });
    expect(floor.litAt(30)).toEqual(new Set([3, 7]));
    expect(floor.litAt(darkAt)).toEqual(new Set());
    expect(floor.litAt(30)).toEqual(new Set());
    expect(JSON.stringify(floor)).not.toContain("7");
  });

  test("shows nothing once the game is over", () => {
    const floor = new Floor({ ...details, live: [3, 7] });
    floor.update({ ...details, isOff: true });
    expect(floor.litAt(30)).toEqual(new Set());
  });
});

describe("what the page says", () => {
  const start = floorHalfWidth + 1;
  const pawns = [
    createPawn(-start, 0),
    createPawn(0, 0),
    createPawn(start, 0),
    { ...createPawn(1, 1), y: -3 },
  ];
  const moment: Moment = {
    phase: "PLAYING",
    startsIn: 0,
    step: opensAt + 10,
    seenStep: opensAt + 5,
    pawns,
    winners: [],
  };
  const game = shortCircuit.start(details, 4);
  const describeAll = (changes: Partial<Moment> = {}) =>
    pawns.map((_, position) =>
      game.describePawn(position, { ...moment, ...changes }),
    );

  test("tells who dares and who does not", () => {
    expect(describeAll()).toEqual([
      "traut sich nicht",
      "auf Zehen",
      "drüben",
      "gut durch",
    ]);
    expect(describeAll({ step: 40, seenStep: 36 })[0]).toBe("merkt sich was");
    const over = { phase: "RANKING", winners: [2] } as const;
    expect(describeAll(over)).toEqual([
      "steht noch",
      "steht noch",
      "gut isoliert",
      "gut durch",
    ]);
  });

  test("tells what to do, and then how much time is left", () => {
    const read = (step: number) =>
      game.readMeter({ ...moment, step, seenStep: step });
    expect(read(5)).toEqual({ value: "Achtung!", caption: "Runde 1 von 6" });
    expect(read(30).value).toBe("Merken!");
    expect(read(200 - 45).value).toBe("1,5");
    expect(read(201).value).toBe("Aus!");
  });

  test("points to the other mat, but never to a safe plate", () => {
    const own = pawns.map((_, position) => game.findTarget?.(position, moment));
    const [waiting, walking, across] = own;
    expect(waiting?.[0]).toBeGreaterThan(floorHalfWidth);
    // The same for everybody, wherever they are.
    expect(walking).toEqual(waiting);
    expect(across).toBeUndefined();
    const early = { ...moment, step: opensAt - 5 };
    expect(game.findTarget?.(0, early)).toBeUndefined();
  });

  test("tells once who is across, and warns the others in time", () => {
    const round = shortCircuit.start(details, 4);
    const tell = (step: number) =>
      round.findHappenings?.({ ...moment, step }, moment);
    expect(tell(opensAt - 1)).toEqual([]);
    expect(tell(opensAt + 10)).toEqual([
      { kind: "BRING", position: 2, text: "Drüben!" },
    ]);
    expect(tell(opensAt + 11)).toEqual([]);
    expect(tell(200 - 30)).toEqual([
      { kind: "WARN", position: 0, text: "Hopp!" },
      { kind: "WARN", position: 1, text: "Hopp!" },
    ]);
    expect(tell(200 - 29)).toEqual([]);
  });

  test("counts how many somebody has outlived", () => {
    const values = pawns.map(
      (_, position) => game.readScore?.(position, moment)?.value,
    );
    expect(values).toEqual([1, 1, 1, 0]);
  });

  test("speaks of one or of several", () => {
    expect(shortCircuit.describeExit(["Tom"])).toBe("Tom ist gut durch.");
    expect(shortCircuit.describeExit(["Mia", "Tom"])).toBe(
      "Mia und Tom sind gut durch.",
    );
  });

  test("everybody waits where the server put them", () => {
    expect(game.waitingPawns).toHaveLength(3);
    expect(game.waitingPawns.every(({ x }) => x < -floorHalfWidth)).toBe(true);
  });
});
