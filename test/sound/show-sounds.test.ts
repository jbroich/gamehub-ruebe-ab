import { describe, expect, test } from "vitest";
import {
  beats,
  readStage,
  type StageMoment,
} from "../../src/client/ending/stage-moment.ts";
import {
  findShowMood,
  planShowSounds,
  showDesigns,
  ShowListener,
} from "../../src/client/sound/show-sounds.ts";
import type { ShowEvent, ShowView } from "../../src/shared/board.ts";
import { FakeSpeaker } from "./fake-audio.ts";

const cast = ["KNARZ", "ZUNDER", "BARON", "SPLITTER"] as const;
const steps: readonly ShowEvent[] = [
  { type: "SHOW_STARTED" },
  { type: "AWARDS_MISSING" },
  { type: "AWARD_ANNOUNCED", award: "STEPS" },
  { type: "AWARD_COUNTED", award: "STEPS", counts: [60, 41, 3, 0] },
  { type: "AWARD_GIVEN", award: "STEPS", figures: [0], count: 60 },
  { type: "RECKONING_STARTED" },
  { type: "PLACE_REVEALED", placement: 4, figures: [3] },
  { type: "DECIDER_STARTED", figures: [0, 1] },
  { type: "WINNER_REVEALED", figures: [0, 1] },
];
const lengthMs = 3400;
const turf = (owner: number, pad: number) => ({
  owner,
  pad,
  takeoverPrice: 12,
});
const board = {
  figures: cast.map(() => ({ pad: 0, cash: 5 })),
  turfs: [turf(0, 1), turf(0, 2), turf(0, 3), turf(1, 4)],
};

function listen(step: ShowEvent, from = 0) {
  const speaker = new FakeSpeaker();
  const listener = new ShowListener({ speaker, cast });
  const show: Pick<ShowView, "step" | "lengthMs" | "revealed"> = {
    step,
    lengthMs,
    revealed: [],
  };
  const heard: { name: string; at: number }[] = [];
  const moments: StageMoment[] = [];
  for (let ms = from; ms < lengthMs; ms += 10) {
    const moment = readStage(board, show, ms);
    moments.push(moment);
    listener.hear(moment, lengthMs);
    for (const name of speaker.take()) heard.push({ name, at: ms / lengthMs });
  }
  return { heard, moments };
}

test.each(steps.map((step) => [step.type, step] as const))(
  "%s only needs what was recorded, in the order of time",
  (_, step) => {
    const cues = planShowSounds(step, { seconds: 5, cast });
    const times = cues.map(({ at }) => at);
    expect(times).toEqual(times.toSorted((one, other) => one - other));
    for (const { design } of cues) expect(showDesigns).toContain(design);
    expect(times.every((at) => at >= 0 && at < 5)).toBe(true);
  },
);

describe("what is to be heard is to be seen", () => {
  test("a blow for every crate that lands", () => {
    const { heard } = listen({ type: "SHOW_STARTED" });
    const crates = heard.filter(({ name }) => name === "crate lands");
    expect(crates.map(({ at }) => at.toFixed(2))).toEqual(
      [0, 1, 2].map((index) => {
        const { firstCrateAt, lastCrateAt } = beats.start;
        const at = firstCrateAt + (index / 2) * (lastCrateAt - firstCrateAt);
        return at.toFixed(2);
      }),
    );
  });

  test("nothing ticks once everybody has counted", () => {
    const { heard } = listen(steps[3] as ShowEvent);
    const ticks = heard.filter(({ name }) => name === "coin is counted");
    expect(ticks.length).toBeGreaterThan(10);
    expect(ticks.at(-1)?.at).toBeLessThanOrEqual(beats.race.until + 0.01);
  });

  test("the drums stop, and then it is quiet", () => {
    const { heard } = listen({ type: "DECIDER_STARTED", figures: [0, 1] });
    const drums = heard.filter(({ name }) => name === "die");
    expect(drums.length).toBeGreaterThan(12);
    expect(heard.at(-1)?.at).toBeLessThan(beats.decider.silentAt);
  });

  test("whoever comes late does not hear what is long over", () => {
    const { heard } = listen({ type: "WINNER_REVEALED", figures: [0] }, 3000);
    expect(heard.map(({ name }) => name)).not.toContain("title hits the wall");
  });
});

test("the band holds its breath whenever something is about to be decided", () => {
  const moodAt = (step: ShowEvent, share: number) =>
    findShowMood(
      readStage(board, { step, lengthMs, revealed: [] }, share * lengthMs),
    );
  const race = steps[3] as ShowEvent;
  expect(moodAt(race, 0.3)).toBe("SNEAKING");
  expect(moodAt(race, beats.race.until + 0.01)).toBe("SILENT");
  expect(moodAt({ type: "DECIDER_STARTED", figures: [0, 1] }, 0)).toBe(
    "SILENT",
  );
  expect(moodAt({ type: "WINNER_REVEALED", figures: [0] }, 0)).toBe("WINNING");
});
