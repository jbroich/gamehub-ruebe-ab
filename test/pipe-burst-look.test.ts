import { describe, expect, test } from "vitest";
import type { MinigameRound } from "../src/client/minigames/minigame.ts";
import type { Moment } from "../src/client/minigames/moment.ts";
import { pipeBurst } from "../src/client/minigames/pipe-burst/pipe-burst.ts";
import {
  countWater,
  createPlumbers,
  type PipeBurstDetails,
  readSwing,
} from "../src/shared/minigames/pipe-burst.ts";
import type { Pawn } from "../src/shared/movement.ts";
import { packKeys } from "../src/shared/vehicle.ts";
import { badConnection, createWanderers, World } from "./network.ts";

const details: PipeBurstDetails = {
  landings: [
    { step: 100, side: 1, buck: 1 },
    { step: 300, side: -1, buck: 1 },
  ],
};
const momentAt = (step: number, changes: Partial<Moment> = {}): Moment => ({
  phase: "PLAYING",
  startsIn: 0,
  step,
  seenStep: step,
  pawns: createPlumbers(4),
  winners: [],
  ...changes,
});
/** Changes the marks of one pawn: keys, run-up, pushing, ram, how, knock, wash. */
function mark(position: number, marks: number[]): Pawn[] {
  return createPlumbers(4).map((pawn, other) =>
    other === position
      ? { ...pawn, ride: { gauges: pawn.ride?.gauges ?? [], marks } }
      : pawn,
  );
}

describe("what the page says", () => {
  const game = pipeBurst.start(details, 4);

  test("the goal fits into one line, and nobody has to read much", () => {
    expect(pipeBurst.goal?.length).toBeLessThanOrEqual(60);
    expect(pipeBurst.explanation.length).toBeLessThan(60);
  });

  test("both teams know in which direction they push", () => {
    expect(game.teams?.map(({ positions }) => positions)).toEqual([
      [0, 1],
      [2, 3],
    ]);
    const [first, second] = game.teams ?? [];
    expect(first?.task).toContain("rechts");
    expect(second?.task).toContain("links");
  });

  test("counts the loads of both teams, and what the next one is worth", () => {
    const read = (step: number) =>
      [0, 1, 2, 3].map((position) => {
        const score = game.readScore?.(position, momentAt(step));
        return score?.value;
      });
    expect(read(99)).toEqual([0, 0, 0, 0]);
    expect(read(100)).toEqual([1, 1, 0, 0]);
    expect(read(300)).toEqual([1, 1, 1, 1]);
    expect(game.readMeter(momentAt(310)).value).toBe("+1");
    expect(game.readMeter(momentAt(400)).value).toBe("+2");
  });

  test("tells who got a load, and that there is more in the next one", () => {
    const tell = (step: number) => game.tellNews?.(momentAt(step), []);
    expect(tell(50)).toBe("");
    expect(tell(110)).toBe("Team Hell kriegt 1.");
    expect(tell(155)).toBe("");
    expect(tell(310)).toBe("Team Dunkel kriegt 1.");
    expect(tell(355)).toBe("Mehr Druck! Jetzt geht’s um 2.");
    expect(tell(500)).toBe("");
  });

  test("tells every ram and every shower once, and names the own ones", () => {
    const round = pipeBurst.start(details, 4);
    round.join?.(2);
    const calm = momentAt(50);
    const thrown = momentAt(51, { pawns: mark(2, [4, 0, 0, 0, 0, 12, 0]) });
    const flying = momentAt(52, { pawns: mark(2, [4, 0, 0, 0, 0, 11, 0]) });
    const washed = momentAt(100, { pawns: mark(3, [4, 0, 0, 0, 0, 0, 27]) });
    expect(round.findHappenings?.(calm, calm)).toEqual([]);
    expect(round.findHappenings?.(thrown, calm)).toEqual([
      { kind: "HIT", position: 2, text: "Rums!" },
    ]);
    expect(round.findHappenings?.(flying, thrown)).toEqual([]);
    // A page that corrects its guess does not tell it again.
    expect(round.findHappenings?.(thrown, calm)).toEqual([]);
    expect(round.findHappenings?.(washed, momentAt(99))).toEqual([
      { kind: "HIT", position: 3 },
    ]);
  });

  test("points to the pipe, on the own side of it", () => {
    const [x = 0] = game.findTarget?.(0, momentAt(500)) ?? [];
    const [otherX = 0] = game.findTarget?.(2, momentAt(500)) ?? [];
    expect(x).toBeLessThan(0);
    expect(otherX).toBeCloseTo(-x);
    // While it lies over a tank, there is nothing to do.
    expect(game.findTarget?.(0, momentAt(110))).toBeUndefined();
    const pushing = momentAt(500, { pawns: mark(0, [4, 0, 1, 0, 0, 0, 0]) });
    expect(game.findTarget?.(0, pushing)).toBeUndefined();
  });

  test("tells what everybody is doing", () => {
    const tell = (marks: number[]) =>
      game.describePawn(1, momentAt(500, { pawns: mark(1, marks) }));
    expect(tell([4, 0, 0, 0, 0, 0, 0])).toBe("holt aus");
    expect(tell([4, 9, 0, 0, 0, 0, 0])).toBe("nimmt Anlauf");
    expect(tell([4, 0, 1, 0, 0, 0, 0])).toBe("drückt");
    expect(tell([4, 0, 1, 9, 80, 0, 0])).toBe("rammt");
    expect(tell([4, 0, 0, 0, 0, 0, 9])).toBe("wird geduscht");
  });
});

describe("the demo", () => {
  test.each([
    [4, 0],
    [4, 3],
    [6, 1],
    [6, 5],
    [4, -1],
  ])("of %d figures shows %d both sides of it", (figureCount, own) => {
    const demo = pipeBurst.demo?.start(figureCount, own);
    if (!demo) throw new Error("There is no demo");
    const { rules, steer, captions, length, star } = demo;
    expect(star).toBe(Math.max(0, own));
    expect(length / 30).toBeGreaterThan(8);
    expect(length / 30).toBeLessThan(15);
    expect(captions.length).toBeLessThanOrEqual(4);
    for (const { text } of captions) expect(text.length).toBeLessThan(46);
    let { pawns } = rules;
    let hasRun = false;
    for (let step = 1; step <= length; step++) {
      const inputs = steer(pawns, step);
      hasRun ||= inputs[star]?.x !== 0;
      pawns = rules.step(pawns, inputs, step);
    }
    expect(hasRun).toBe(true);
    // The own team first, and then the others.
    const shown = rules.details as PipeBurstDetails;
    const side = star < figureCount / 2 ? 1 : -1;
    expect(shown.landings.map((landing) => landing.side)).toEqual([
      side,
      -side,
    ]);
    expect(countWater(shown, side)).toBe(1);
    const starts = shown.landings.map(({ step }) => step);
    expect(captions.map(({ from }) => from)).toEqual(
      expect.arrayContaining(starts),
    );
  });
});

test("a page guesses that everybody keeps on pressing the same keys", () => {
  const input = { x: -1, z: 1, jump: false, shove: true };
  const [, pawn] = mark(1, [packKeys(input), 0, 0, 0, 0, 0, 0]);
  const guess = pipeBurst.start(details, 4).guessInput;
  expect(guess?.(pawn as Pawn)).toEqual(input);
});

describe("two pages that push the same pipe", () => {
  /** The largest change of the pipe from one frame to the next. */
  function watchPipe(guessInput: MinigameRound["guessInput"]): number {
    const { move } = pipeBurst.start({ landings: [] }, 4);
    const world = new World({
      starts: createPlumbers(4),
      // As if it was free all the time.
      arena: {
        server: (pawns, inputs) => move(pawns, inputs, 60),
        page: () => (pawns, inputs) => move(pawns, inputs, 60),
      },
      conditions: badConnection,
      guessInput,
      seed: 3,
      readInput: createWanderers(3),
    });
    world.run(1500);
    let largest = 0;
    const before = world.pages.map(() => undefined as number | undefined);
    world.onFrame = (player) => {
      const swing = readSwing(world.shownBy(player));
      largest = Math.max(largest, Math.abs(swing - (before[player] ?? swing)));
      before[player] = swing;
    };
    world.run(12_000);
    return largest;
  }

  test("never see it jump, even over a bad connection", () => {
    const { guessInput } = pipeBurst.start({ landings: [] }, 4);
    expect(watchPipe(guessInput)).toBeLessThan(0.08);
  });
});
