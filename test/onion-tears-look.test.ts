import { describe, expect, test } from "vitest";
import type { Moment } from "../src/client/minigames/moment.ts";
import { onionTears as look } from "../src/client/minigames/onion-tears/onion-tears.ts";
import { OnionWatch } from "../src/client/minigames/onion-tears/onion-watch.ts";
import { describeOnion } from "../src/client/minigames/onion-tears/words.ts";
import {
  createOnionTearsPawns,
  type Ending,
  onionTears,
  type OnionResult,
  type OnionTearsDetails,
} from "../src/shared/minigames/onion-tears.ts";

/** The second one has given up, so there will be another onion. */
const result: OnionResult = {
  step: 100,
  endings: ["HELD", "CLOSED"],
  cuts: [28, 52, 75, 97],
  faces: [0, 3],
};
const details: OnionTearsDetails = {
  opensAt: 100 + onionTears.showSteps,
  cuts: [100 + onionTears.showSteps + onionTears.firstCutSteps],
  faces: [1, 1],
  log: [result],
};

function momentAt(seenStep: number, more: Partial<Moment> = {}): Moment {
  return {
    phase: "PLAYING",
    startsIn: 0,
    step: seenStep + 5,
    seenStep,
    pawns: createOnionTearsPawns(),
    winners: [],
    ...more,
  };
}

describe("what a page shows", () => {
  const watch = new OnionWatch(details, { burn: 0.4, grip: "NONE" });

  test("nobody cries before the knife was there", () => {
    // The page already has the news, but does not show them yet.
    expect(watch.findOnion(momentAt(99)).result).toBeUndefined();
    expect(watch.findLook(1, momentAt(99))).toBe(3);
    expect(watch.readTissues(momentAt(99))).toEqual([2, 2]);
    expect(watch.findLook(1, momentAt(100))).toBe("SHUT");
    expect(watch.findLook(0, momentAt(100))).toBe(0);
    expect(watch.readTissues(momentAt(100))).toEqual([2, 1]);
  });

  test("the slices stay on the table until the next onion comes", () => {
    const { showSteps } = onionTears;
    expect(watch.countSlices(momentAt(99))).toBe(4);
    expect(watch.countSlices(momentAt(100 + showSteps - 1))).toBe(4);
    expect(watch.countSlices(momentAt(100 + showSteps))).toBe(0);
    expect(watch.findLook(0, momentAt(100 + showSteps))).toBe(1);
  });

  test("the knife falls in the own step, like every key", () => {
    const next = details.cuts[0] ?? 0;
    const moment = momentAt(next - 15, { step: next - 8 });
    expect(watch.findStepsToCut(moment)).toBe(8);
    expect(watch.findStepsToCut(momentAt(110))).toBeUndefined();
    const over = momentAt(next - 15, { phase: "RANKING" });
    expect(watch.findStepsToCut(over)).toBeUndefined();
  });

  test("after the tears, nobody clears the table", () => {
    const crying: OnionResult = { ...result, endings: ["CRIED", "HELD"] };
    const other = new OnionWatch({ ...details, log: [crying] });
    for (const step of [105, 500]) {
      expect(other.findLook(0, momentAt(step))).toBe("WEEPING");
      expect(other.findLook(1, momentAt(step))).toBe(3);
      expect(other.countSlices(momentAt(step))).toBe(4);
    }
  });

  test("the own eyes do not tell that it is over before the picture does", () => {
    const running: OnionTearsDetails = { ...details, log: [] };
    const own = new OnionWatch(running, { burn: 0.95, grip: "NONE" });
    // The next onion begins with less, and the page already knows that.
    own.update(details, { burn: 0.42, grip: "NONE" });
    expect(own.readOwnBurn(0, momentAt(99))).toBe(0.95);
    expect(own.readOwnBurn(0, momentAt(101))).toBe(0.95);
    expect(own.readOwnBurn(0, momentAt(100 + onionTears.showSteps))).toBe(0.42);
    // Whoever cries has reached the end, although nobody has sent that.
    const crying: OnionResult = { ...result, endings: ["CRIED", "HELD"] };
    own.update({ ...details, log: [crying] }, { burn: 0.42, grip: "NONE" });
    expect(own.readOwnBurn(0, momentAt(101))).toBe(1);
  });
});

describe("words", () => {
  const names = ["Mia", "Jonas"];
  const endings: Ending[] = ["HELD", "CLOSED", "CRIED"];

  test("fit how an onion ended", () => {
    const describe = (first: Ending, second: Ending) =>
      describeOnion({ ...result, endings: [first, second] }, names);
    expect(describe("HELD", "CRIED")).toBe("Jonas heult Rotz und Wasser.");
    expect(describe("CLOSED", "HELD")).toBe("Mia kneift die Augen zu.");
    const lines = endings.flatMap((first) =>
      endings
        .filter((second) => first !== "HELD" || second !== "HELD")
        .map((second) => describe(first, second)),
    );
    expect(lines.every((line) => line.length < 45)).toBe(true);
    expect(new Set(lines).size).toBeGreaterThan(5);
  });

  test("tell what everybody can see, and never the exact number", () => {
    const round = look.start(details, 2, { burn: 0.42, grip: "CLEAN" });
    expect(round.describePawn(1, momentAt(99))).toBe("gleich läuft’s");
    expect(round.describePawn(1, momentAt(101))).toBe("macht zu");
    expect(round.tellNews?.(momentAt(99), names)).toBe("");
    expect(round.tellNews?.(momentAt(101), names)).toBe(
      "Jonas kneift die Augen zu.",
    );
    const ranking = momentAt(200, { phase: "RANKING" });
    expect(round.describePawn(0, ranking)).toBe("noch 2 Tücher");
    for (const position of [0, 1]) {
      expect(round.describePawn(position, momentAt(200))).not.toMatch(/\d/);
    }
  });
});
