import { expect, test } from "vitest";
import type { CharacterName } from "../../src/client/characters.ts";
import { planCoins } from "../../src/client/minigames/finale/coins.ts";
import { planFinale } from "../../src/client/minigames/finale/plan.ts";
import {
  FinaleListener,
  finaleDesigns,
} from "../../src/client/sound/finale-sounds.ts";
import { FakeSpeaker } from "./fake-audio.ts";

const plan = planFinale(6.8);
const cast: readonly CharacterName[] = ["KNARZ", "SPLITTER", "LOCKE"];

/** Plays the end and writes down when everything was to be heard. */
function listen({
  groups = [[1], [0], [2]],
  from = 0,
}: {
  groups?: readonly (readonly number[])[];
  from?: number;
} = {}) {
  const speaker = new FakeSpeaker();
  const listener = new FinaleListener({ speaker, cast });
  const heard: { at: number; name: string }[] = [];
  const prizes = groups.length > 1 ? cast.map((_, who) => who + 1) : [];
  const coins = planCoins(prizes, plan.payingSeconds);
  for (let seconds = from; seconds <= plan.seconds; seconds += 1 / 60) {
    listener.hear({ seconds, plan, groups, coins });
    for (const name of speaker.take()) heard.push({ at: seconds, name });
  }
  const names = heard.map(({ name }) => name);
  const timeOf = (name: string) =>
    heard.find((sound) => sound.name === name)?.at ?? NaN;
  return { names, timeOf, speaker };
}

test("begins with the whistle and ends with the money", () => {
  const { names, timeOf } = listen();
  expect(names[0]).toBe("final whistle");
  expect(names.at(-1)).toBe("all is paid");
  expect(timeOf("shutter of the stage")).toBeLessThan(plan.stageAt);
  expect(timeOf("title hits the wall")).toBeCloseTo(plan.titleAt, 1);
  expect(timeOf("tomato hits")).toBeCloseTo(plan.peltedAt, 1);
  expect(timeOf("coin is counted")).toBeGreaterThan(plan.paidAt);
  const counted = names.filter((name) => name === "coin is counted");
  expect(counted).toHaveLength(2);
});

test("only the winner makes an entrance", () => {
  expect(listen().names).toContain("shovel is played");
  expect(listen().names).not.toContain("crate is crushed");
  const { names } = listen({ groups: [[0, 2], [1]] });
  expect(names).toContain("crate is crushed");
  expect(names).toContain("handbag slams");
  expect(names).not.toContain("shovel is played");
});

test("nobody makes an entrance if nobody has won", () => {
  const { names } = listen({ groups: [[0, 1, 2]] });
  expect(names).not.toContain("coin is counted");
  expect(names).not.toContain("shovel is played");
});

test("whoever comes late does not hear everything at once", () => {
  const { names } = listen({ from: 4 });
  expect(names).not.toContain("final whistle");
  expect(names.at(-1)).toBe("all is paid");
});

test("everything of it is recorded before", () => {
  const { speaker } = listen({ groups: [[0, 1, 2], []] });
  const known = new Set(finaleDesigns);
  for (const design of speaker.designs) {
    expect(known).toContain(design);
  }
});
