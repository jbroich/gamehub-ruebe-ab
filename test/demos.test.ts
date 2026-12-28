import { describe, expect, test } from "vitest";
import { DemoPlay } from "../src/client/minigames/frame/demo-play.ts";
import { findKeyCaps } from "../src/client/minigames/frame/key-caps.ts";
import { findKeyHelp } from "../src/client/minigames/frame/Keyboard.tsx";
import { minigames as looks } from "../src/client/minigames/list.ts";
import type { Demo, Team } from "../src/client/minigames/minigame.ts";
import { minigames } from "../src/server/minigames/list.ts";
import { type Input, stepsPerSecond } from "../src/shared/movement.ts";

const seconds = (steps: number) => steps / stepsPerSecond;
/** Nobody reads more in the time a caption stays. */
const longestCaption = 45;
const longestGoal = 60;
const longestMeaning = 24;
const mostKeys = 3;
/** Without any key or news. A crate that is being opened is news for longer. */
const [longestPause, longestNews] = [2, 4];

const demos = minigames.flatMap(({ id, figureCounts }) => {
  const look = looks[id];
  if (!look?.demo) return [];
  return [{ id, figureCounts, look, demo: look.demo }];
});

/** Plays it once, and remembers what everybody did. */
function rehearse(demo: Demo, figureCount: number, own: number) {
  const round = demo.start(figureCount, own);
  const { rules, steer, length } = round;
  const played: Input[][] = [];
  /** What the game itself has told everybody, step by step. */
  const told: string[] = [];
  let { pawns } = rules;
  for (let step = 1; step <= length; step++) {
    const isOver = rules.isOver;
    const inputs = isOver ? [] : steer(pawns, step);
    pawns = rules.step(pawns, inputs, step);
    if (isOver) continue;
    played.push(inputs);
    told.push(JSON.stringify(rules.details));
  }
  return { ...round, pawns, played, told };
}

/** Which side somebody is on, and what they do there. */
function findRole(teams: readonly Team[] | undefined, position: number) {
  const isPart = ({ positions }: { positions: readonly number[] }) =>
    positions.includes(position);
  const team = teams?.find(isPart);
  return [team?.name, team?.jobs?.find(isPart)?.name];
}

describe.each(demos)("the example of $id", (entry) => {
  const { figureCounts, look, demo } = entry;

  test.each([...figureCounts])("shows how it is done, with %i", (count) => {
    const example = rehearse(demo, count, 0);
    const { star, length, captions, played, told } = example;
    expect(seconds(length)).toBeGreaterThanOrEqual(8);
    expect(seconds(length)).toBeLessThanOrEqual(15);

    // Something new happens all the time, whoever does it.
    let quietSince = 0;
    let before = "";
    let newsAt = -Infinity;
    played.forEach((inputs, index) => {
      expect(inputs).toHaveLength(count);
      const now = JSON.stringify(
        inputs.map(({ x, z, jump, shove }) => [x, z, jump, shove]),
      );
      if (told[index] !== told[index - 1]) newsAt = index;
      if (now !== before) quietSince = index;
      before = now;
      if (seconds(index - newsAt) < longestNews) return;
      const quietSeconds = seconds(index - quietSince);
      expect(quietSeconds, `step ${index}`).toBeLessThan(longestPause);
    });

    // The star has nothing but keys, and uses them.
    const ownInputs = played.map((inputs) => inputs[star]);
    for (const input of ownInputs) {
      for (const direction of [input?.x, input?.z]) {
        expect([-1, 0, 1]).toContain(direction);
      }
    }
    const teams = look.start(demo.start(count, 0).rules.details, count).teams;
    const helps = findKeyHelp(look.keys, teams, star);
    expect(helps.length).toBeGreaterThan(0);
    expect(helps.length).toBeLessThanOrEqual(mostKeys);
    for (const { keys, meaning } of helps) {
      expect(meaning.length, meaning).toBeLessThanOrEqual(longestMeaning);
      expect(findKeyCaps(keys), `"${keys}" is no key`).toBeDefined();
    }

    expect(captions.length).toBeGreaterThanOrEqual(2);
    expect(captions.length).toBeLessThanOrEqual(5);
    expect(captions[0]?.from).toBe(0);
    captions.forEach(({ from, text }, index) => {
      expect(text.length, text).toBeLessThanOrEqual(longestCaption);
      const until = captions[index + 1]?.from ?? length;
      // Long enough to read it, and to look at the picture as well.
      expect(seconds(until - from), text).toBeGreaterThanOrEqual(1.4);
    });
  });

  test("lights up every key that it names", () => {
    const [count = 4] = figureCounts.toReversed();
    const show = new DemoPlay(look, demo, count, 0);
    const missing = new Set(
      findKeyHelp(look.keys, show.round.teams, show.own).map(
        ({ keys }) => keys,
      ),
    );
    while (!show.isOver) {
      show.advance(1 / stepsPerSecond);
      for (const keys of [...missing]) {
        const caps = findKeyCaps(keys)?.groups.flatMap(({ caps }) => caps);
        if (caps?.some(({ press }) => show.isPressed(press))) {
          missing.delete(keys);
        }
      }
    }
    expect([...missing]).toEqual([]);
  });

  test("always runs the same way", () => {
    const [count = 4] = figureCounts;
    const once = rehearse(demo, count, 0);
    expect(rehearse(demo, count, 0).played).toEqual(once.played);
  });

  test("shows everybody what they will do themselves", () => {
    for (const count of figureCounts) {
      for (let own = -1; own < count; own++) {
        const { rules, star } = demo.start(count, own);
        expect(star).toBeGreaterThanOrEqual(0);
        expect(star).toBeLessThan(count);
        if (own < 0) continue;
        const { teams } = look.start(rules.details, count);
        expect(findRole(teams, star)).toEqual(findRole(teams, own));
      }
    }
  });

  test("comes with little to read", () => {
    const { goal = "", explanation } = look;
    expect(goal).not.toBe("");
    expect(goal.length, goal).toBeLessThanOrEqual(longestGoal);
    const sentences = explanation.split(/[.!?](?:\s|$)/).filter(Boolean);
    expect(sentences.length, explanation).toBeLessThanOrEqual(2);
  });
});
