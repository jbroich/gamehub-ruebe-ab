import { expect, test } from "vitest";
import { flySwatter as look } from "../src/client/minigames/fly-swatter/fly-swatter.ts";
import type { Moment } from "../src/client/minigames/moment.ts";
import { flySwatter } from "../src/server/minigames/fly-swatter.ts";
import {
  flySwatter as numbers,
  type Outcome,
  readSwatter,
} from "../src/shared/minigames/fly-swatter.ts";
import { idle, type Pawn } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { badConnection, World } from "./network.ts";

interface Strike {
  readonly step: number;
  readonly outcome: Outcome;
}

test("with 100 ms delay, whoever sees a hit gets it", () => {
  const { falls } = numbers.strike;
  let strikes = 0;
  let surprises = 0;
  for (const seed of [1, 2, 3]) {
    const { rules, createBot } = flySwatter.create({
      figureCount: 4,
      random: createRandom(seed),
    });
    const rounds = rules.pawns.map((_, player) => {
      const round = look.start(rules.details, 4);
      round.join?.(player);
      return round;
    });
    const bots = rules.pawns.map((_, position) =>
      createBot({
        position,
        strength: "AVERAGE",
        random: createRandom(10 * seed + position),
      }),
    );
    /** What a page showed at first, and what the server made of it. */
    const guesses = rules.pawns.map(() => [] as Strike[]);
    const truths = rules.pawns.map(() => [] as Strike[]);
    const before: (Moment | undefined)[] = [];
    const world: World = new World({
      starts: rules.pawns,
      arena: {
        server(pawns, inputs, step) {
          const moved = rules.step(pawns, inputs, step);
          moved.forEach((pawn, player) => {
            const last = readSwatter(pawns[player] as Pawn);
            const { strike, outcome } = readSwatter(pawn);
            const isDown = strike === falls && last.strike < falls;
            if (isDown && outcome) truths[player]?.push({ step, outcome });
          });
          return moved;
        },
        page: (player) => rounds[player]?.move ?? ((pawns) => [...pawns]),
      },
      conditions: badConnection,
      seed,
      readInput: (player) => {
        const shown = world.shownBy(player);
        const steps = world.pages[player]?.mirror.visibleSteps;
        if (shown.length === 0 || !steps) return idle;
        return bots[player]?.(shown, Math.round(steps.others)) ?? idle;
      },
    });
    world.onFrame = (player) => {
      const pawns = world.shownBy(player);
      const steps = world.pages[player]?.mirror.visibleSteps;
      if (!steps || pawns.length === 0) return;
      const moment: Moment = {
        phase: "PLAYING",
        startsIn: 0,
        step: steps.own,
        seenStep: steps.others,
        pawns,
        winners: [],
      };
      const last = before[player] ?? moment;
      rounds[player]?.findHappenings?.(moment, last);
      before[player] = moment;
      const { outcome } = readSwatter(pawns[player] as Pawn);
      const wasFree = !readSwatter(last.pawns[player] as Pawn).outcome;
      if (outcome && wasFree) {
        guesses[player]?.push({ step: steps.own, outcome });
      }
    };
    while (world.now < 34_000 && !rules.isOver) {
      world.run(50);
      for (const round of rounds) round.update(rules.details);
    }
    truths.forEach((list, player) => {
      for (const { step, outcome } of list) {
        // Nobody can know what somebody else has just begun.
        if (outcome === "BLOCKED") continue;
        strikes++;
        const guess = guesses[player]?.find(
          (one) => Math.abs(one.step - step) < 9,
        );
        if (guess?.outcome !== outcome) surprises++;
      }
    });
  }
  expect(strikes).toBeGreaterThan(60);
  expect(surprises / strikes).toBeLessThan(0.08);
});
