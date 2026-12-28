import { expect, test } from "vitest";
import { createPickleJarSounds } from "../../src/client/minigames/pickle-jar/sounds.ts";
import {
  createPickleJarRules,
  Jar,
  pickleJar,
  type PickleJarDetails,
} from "../../src/shared/minigames/pickle-jar.ts";
import { idle } from "../../src/shared/movement.ts";
import { createRandom } from "../../src/shared/random.ts";
import { listenToGame } from "./listen-to-game.ts";

/** Everybody stands still until their slice goes down, and lies there then. */
function listenTo(steps: number, x = 0) {
  const rules = createPickleJarRules({
    figureCount: 4,
    random: createRandom(1),
  });
  const jar = new Jar(rules.details as PickleJarDetails);
  const sounds = createPickleJarSounds(jar);
  const { hasSteps } = sounds;
  let { pawns } = rules;
  const show = listenToGame(sounds, pawns);
  const heard: { name: string; step: number }[] = [];
  const loops: string[] = [];
  let fallCount = 0;
  for (let step = 1; step <= steps; step++) {
    const before = pawns;
    pawns = rules.step(
      pawns,
      pawns.map((pawn) => (pawn.isWet ? { ...idle, x } : idle)),
      step,
    );
    fallCount += pawns.filter(
      (pawn, at) => pawn.isWet && !before[at]?.isWet,
    ).length;
    jar.details = rules.details as PickleJarDetails;
    const moment = show({ step, seenStep: step, pawns });
    heard.push(...moment.names.map((name) => ({ name, step })));
    loops.push(...moment.loops);
  }
  const canStep = (position: number) =>
    typeof hasSteps === "function" && hasSteps(position);
  return { jar, heard, loops, fallCount, pawns, canStep };
}

const namesOf = (heard: readonly { name: string }[], wanted: string) =>
  heard.filter(({ name }) => name === wanted);

test("everybody falls in once, and has no feet afterwards", () => {
  const { heard, fallCount, pawns, canStep } = listenTo(240);
  expect(fallCount).toBeGreaterThan(0);
  expect(namesOf(heard, "splash")).toHaveLength(fallCount);
  pawns.forEach(({ y }, position) => expect(canStep(position)).toBe(y !== 0));
});

test("only whoever paddles is heard doing it", () => {
  expect(listenTo(240).loops).toEqual([]);
  expect(listenTo(240, 1).loops).toContain("Gurkenglas paddling");
});

test("a slice cracks when it turns soft, although the page knew before", () => {
  const steps = pickleJar.firstLossStep + 20;
  const { jar, heard } = listenTo(steps);
  const softSteps = jar.lossSteps
    .map((step) => step - pickleJar.softSteps)
    .filter((step) => step <= steps)
    .toSorted((one, other) => one - other);
  expect(softSteps.length).toBeGreaterThan(0);
  const cracks = namesOf(heard, "Gurkenglas slice cracks");
  expect(cracks).toEqual(
    softSteps.map((step) => ({ name: "Gurkenglas slice cracks", step })),
  );
});
