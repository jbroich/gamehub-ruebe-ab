import { expect, test } from "vitest";
import { minigames as looks } from "../../src/client/minigames/list.ts";
import type { Moment } from "../../src/client/minigames/moment.ts";
import {
  designsOf,
  MinigameListener,
} from "../../src/client/sound/minigame-sounds.ts";
import { minigames } from "../../src/server/minigames/list.ts";
import { idle, stepMs, stepsPerSecond } from "../../src/shared/movement.ts";
import { createRandom } from "../../src/shared/random.ts";
import { FakeSpeaker } from "./fake-audio.ts";

const longestSteps = 30 * stepsPerSecond;

// Whoever is last belongs to the other team, if there is one.
const seats = minigames.flatMap((game) => {
  const figureCount = game.figureCounts[0] ?? 4;
  return [0, figureCount - 1].map((own) => [game.id, own, game] as const);
});

test.each(seats)(
  "%s only plays for figure %i what it has announced, whatever happens",
  (id, own, game) => {
    const figureCount = game.figureCounts[0] ?? 4;
    const random = createRandom(5);
    const { rules } = game.create({ figureCount, random });
    const round = looks[id]?.start(rules.details, figureCount);
    if (!round) throw new Error(`${id} is missing in the browser`);
    round.join?.(own);
    const speaker = new FakeSpeaker();
    const characters = Array.from({ length: figureCount }, (_, index) => index);
    const listener = new MinigameListener({
      speaker,
      game: round.sounds,
      own,
      characters,
    });
    let { pawns } = rules;
    let inputs = pawns.map(() => idle);
    for (let step = 1; step <= longestSteps && !rules.isOver; step++) {
      // Everybody hits the keys like a monkey, so that a lot happens.
      if (step % 9 === 0) {
        inputs = pawns.map(() => ({
          x: Math.floor(random() * 3) - 1,
          z: Math.floor(random() * 3) - 1,
          jump: random() < 0.3,
          shove: random() < 0.4,
        }));
      }
      const seen = inputs.map((input) => ({ ...input, seenStep: step }));
      pawns = rules.step(pawns, seen, step);
      round.update(rules.details);
      const moment: Moment = {
        phase: "PLAYING",
        startsIn: 0,
        step,
        seenStep: step,
        pawns,
        winners: [],
      };
      listener.hear(moment, step * stepMs);
    }
    const announced = new Set(designsOf(round.sounds));
    for (const design of speaker.designs) {
      expect(announced, design.name).toContain(design);
    }
    expect(speaker.designs.size).toBeGreaterThan(0);
  },
);
