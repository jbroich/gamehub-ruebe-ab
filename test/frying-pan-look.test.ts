import { describe, expect, test } from "vitest";
import { findHeat } from "../src/client/minigames/frying-pan/flat-picture.ts";
import { fryingPan } from "../src/client/minigames/frying-pan/frying-pan.ts";
import type { Moment } from "../src/client/minigames/moment.ts";
import {
  createFryingPanPawns,
  type FryingPanDetails,
  fryingPan as numbers,
  isGlowing,
  waves,
} from "../src/shared/minigames/frying-pan.ts";

const details: FryingPanDetails = { figureCount: 3, spots: [], tilts: [] };
const pawns = createFryingPanPawns(3);
const moment: Moment = {
  phase: "PLAYING",
  startsIn: 0,
  step: 0,
  seenStep: 0,
  pawns,
  winners: [],
};
const game = fryingPan.start(details, 3);
const [wave] = waves;
const double = waves[numbers.firstDouble];
if (!wave || !double) throw new Error("There are no waves");

describe("what the page says", () => {
  test("counts blisters", () => {
    const texts = [0, 1, 7].map((blisters) =>
      game.describePawn(0, {
        ...moment,
        pawns: pawns.map((pawn) => ({ ...pawn, blisters })),
      }),
    );
    expect(texts).toEqual(["keine Blase", "1 Blase", "7 Blasen"]);
  });

  test("tells how much time is left, and what is counted double", () => {
    const read = (step: number) => game.readMeter({ ...moment, step });
    expect(read(wave.glowsAt - 45)).toEqual({
      value: "1,5",
      caption: "bis es glüht",
    });
    expect(read(wave.glowsAt).value).toBe("Autsch!");
    expect(read(wave.coolsAt)).toEqual({ value: "1/10", caption: "geschafft" });
    expect(read(double.from).caption).toBe("zählt doppelt");
  });

  test("tells when it gets serious", () => {
    const tell = (step: number) => game.tellNews?.({ ...moment, step }, []);
    expect(tell(wave.from)).toBe("");
    expect(tell(double.from + 1)).toBe(
      "Volle Flamme! Jede Blase zählt doppelt.",
    );
    expect(tell(double.coolsAt)).toBe("");
  });
});

test("the picture is as hot as the rules say", () => {
  for (let step = 0; step < 400; step++) {
    // Only full heat hurts, and everybody has to see the difference.
    if (isGlowing(step)) expect(findHeat(step)).toBe(1);
    else expect(findHeat(step)).toBeLessThan(0.92);
  }
  expect(findHeat(wave.from)).toBe(0);
});
