import { describe, expect, test } from "vitest";
import { Eyesight, longestLag } from "../src/server/eyesight.ts";

/** A page that has been sending for a while, always equally far behind. */
function watch(lag: number, steps = 90) {
  const eyesight = new Eyesight();
  for (let step = lag; step < steps; step++) eyesight.judge(step - lag, step);
  return { eyesight, now: steps };
}

describe("what a page claims to have seen", () => {
  test.each([0, 3, 9, 14])("counts with a delay of %i steps", (lag) => {
    const { eyesight, now } = watch(lag);
    expect(eyesight.judge(now - lag, now)).toBe(now - lag);
    expect(eyesight.judge(now + 0.4 - lag, now + 1)).toBe(now + 0.4 - lag);
  });

  test("still counts if a single message takes longer", () => {
    const { eyesight, now } = watch(6);
    expect(eyesight.judge(now - 6, now + 4)).toBe(now - 6);
  });

  test("never goes back to an earlier moment", () => {
    const { eyesight, now } = watch(6);
    expect(eyesight.judge(now - 6, now)).toBe(now - 6);
    expect(eyesight.judge(now - 9, now + 1)).toBe(now - 6);
  });

  test("gains little for a page that holds its inputs back", () => {
    const { eyesight, now } = watch(3);
    // For twelve steps, nothing comes. Then it claims to have seen the first one.
    expect(eyesight.judge(now - 2, now + 12)).toBe(now + 12 - 3 - 6);
  });

  test("ends where nobody else would want to wait any longer", () => {
    const { eyesight, now } = watch(40);
    expect(eyesight.judge(now - 40, now)).toBe(now - longestLag);
  });

  test("cannot be much later than the connection explains", () => {
    const pretend = (roundTrip: number) => {
      const eyesight = new Eyesight();
      const lag = 14;
      let seen = 0;
      for (let step = lag; step < 90; step++) {
        seen = eyesight.judge(step - lag, step, roundTrip);
      }
      return 89 - seen;
    };
    // On a slow connection, that is just how it is.
    expect(pretend(9)).toBe(14);
    expect(pretend(1)).toBe(9);
  });

  test("is never the future", () => {
    const { eyesight, now } = watch(3);
    expect(eyesight.judge(now + 20, now)).toBe(now);
  });

  test("adapts to a connection that becomes slower", () => {
    const { eyesight, now } = watch(3);
    for (let step = now; step < now + 45; step++)
      eyesight.judge(step - 9, step);
    expect(eyesight.judge(now + 46 - 9, now + 46)).toBe(now + 46 - 9);
  });
});
