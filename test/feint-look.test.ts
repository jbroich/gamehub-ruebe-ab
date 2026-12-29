import { describe, expect, test } from "vitest";
import {
  choreograph,
  findAdvance,
  findBeat,
  sceneSpeed,
} from "../src/client/minigames/feint/choreography.ts";
import { feint as look } from "../src/client/minigames/feint/feint.ts";
import { FeintWatch } from "../src/client/minigames/feint/feint-watch.ts";
import {
  describeBite,
  describeExchange,
} from "../src/client/minigames/feint/words.ts";
import type { Moment } from "../src/client/minigames/moment.ts";
import {
  beats,
  createFeintPawns,
  feint,
  type FeintDetails,
  type FeintExchange,
  type FeintMove,
  feintMoves,
  findChoosingSteps,
} from "../src/shared/minigames/feint.ts";
import { stepsPerSecond } from "../src/shared/movement.ts";

type Choice = FeintMove | "NOTHING";
const choices: readonly Choice[] = [...feintMoves, "NOTHING"];
const pairs = choices.flatMap((first) =>
  choices.map((second) => [first, second] as const),
);
const showSeconds = (feint.showSteps / stepsPerSecond) * sceneSpeed;

/** With as much behind it as possible. */
function exchangeOf(first: Choice, second: Choice, step = 100): FeintExchange {
  return {
    step,
    moves: [first, second],
    losses: [beats(second, first) ? 3 : 0, beats(first, second) ? 3 : 0],
  };
}

function momentAt(seenStep: number, more: Partial<Moment> = {}): Moment {
  return {
    phase: "PLAYING",
    startsIn: 0,
    step: seenStep + 5,
    seenStep,
    pawns: createFeintPawns(),
    winners: [],
    ...more,
  };
}

describe("the choreography", () => {
  test.each(pairs)("shows who hits whom: %s against %s", (first, second) => {
    const exchange = exchangeOf(first, second);
    const { parts, impacts } = choreograph(exchange);
    const lost = [0, 0];
    for (const { target, loss, at } of impacts) {
      lost[target] = (lost[target] ?? 0) + loss;
      expect(at).toBeGreaterThan(0.2);
      expect(at).toBeLessThan(showSeconds - 0.5);
    }
    expect(lost).toEqual(exchange.losses);
    parts.forEach((part, position) => {
      const isHit = part.beats.some(({ stunt }) => stunt === "HIT");
      expect(isHit).toBe((exchange.losses[position] ?? 0) > 0);
      // Whatever somebody has chosen is to be seen at some point.
      const move = exchange.moves[position];
      const stunts = part.beats.map(({ stunt }) => stunt);
      expect(stunts).toContain(move === "NOTHING" ? "DOZE" : move);
      // Afterwards, both are ready again and where they were.
      expect(findBeat(part, showSeconds).stunt).toBe("GUARD");
      expect(findAdvance(part, 0)).toBe(0);
      expect(findAdvance(part, showSeconds)).toBeCloseTo(0);
    });
  });

  test.each(pairs)("nobody jumps or runs through: %s, %s", (first, second) => {
    const { parts } = choreograph(exchangeOf(first, second));
    let before = parts.map((part) => findAdvance(part, 0));
    for (let seconds = 0; seconds < showSeconds; seconds += 1 / 60) {
      const now = parts.map((part) => findAdvance(part, seconds));
      now.forEach((advance, position) => {
        const moved = Math.abs(advance - (before[position] ?? 0));
        expect(moved).toBeLessThan(0.22);
        // The ropes are further away than that.
        expect(advance).toBeGreaterThan(-1);
      });
      const [one = 0, other = 0] = now;
      expect(2 * feint.homeX - one - other).toBeGreaterThan(1.1);
      before = now;
    }
  });
});

describe("what a page shows", () => {
  const log = [exchangeOf("STRIKE", "FEINT")];
  const watch = new FeintWatch(
    { opensAt: 142, closesAt: 214, hasChosen: [false, false], log },
    { choice: "BLOCK" },
  );

  test("no tooth is gone before it flies", () => {
    const [impact] = choreograph(log[0] as FeintExchange).impacts;
    const landsAt = 100 + ((impact?.at ?? 0) / sceneSpeed) * stepsPerSecond;
    const teethAt = (step: number) =>
      watch.readStandings(momentAt(step))[1].teeth;
    // The page already has the news, but does not show them yet.
    expect(teethAt(99)).toBe(feint.teeth);
    expect(teethAt(landsAt - 1)).toBe(feint.teeth);
    expect(teethAt(landsAt + 1)).toBe(feint.teeth - 3);
    expect(teethAt(1000)).toBe(feint.teeth - 3);
    expect(watch.findScene(momentAt(99))).toBeUndefined();
    expect(watch.findScene(momentAt(101))).toBeDefined();
    expect(watch.findScene(momentAt(100 + feint.showSteps))).toBeUndefined();
  });

  test("a blow is told once, right when the number changes", () => {
    const round = look.start(watch.details, 2, {});
    const moments = Array.from({ length: 60 }, (_, i) => momentAt(96 + i));
    const scores = moments.map((one) => round.readScore?.(1, one)?.value);
    const hits = moments.flatMap((one, index) =>
      (round.findHappenings?.(one, moments[index - 1] ?? one) ?? []).map(
        ({ kind, position }) => ({ kind, position, index }),
      ),
    );
    expect(hits).toEqual([
      { kind: "HIT", position: 1, index: scores.indexOf(3) },
    ]);
  });

  test("the own choice is marked until everybody can see it", () => {
    const own = new FeintWatch({ ...watch.details, log }, {});
    // The page already has the news, and nothing is chosen for the next one.
    expect(own.findOwnChoice(0, momentAt(97))).toBe("STRIKE");
    expect(own.findOwnChoice(1, momentAt(97))).toBe("FEINT");
    expect(own.findOwnChoice(0, momentAt(100))).toBeUndefined();
  });

  test("the time to choose runs with the own step", () => {
    const leftAt = (step: number) =>
      watch.findTimeLeft(momentAt(step - 5, { step }));
    expect(leftAt(141)).toBeUndefined();
    expect(leftAt(142)).toBe(1);
    expect(leftAt(142 + findChoosingSteps(1) / 2)).toBeCloseTo(0.5);
    expect(leftAt(400)).toBe(0);
  });

  test("words fit what happened, and say nothing too early", () => {
    const names = ["Mia", "Jonas"];
    const round = look.start(watch.details, 2, {});
    round.update(watch.details, undefined);
    expect(round.readBreak?.(momentAt(102), names)).toBeUndefined();
    expect(round.readBreak?.(momentAt(125), names)).toEqual({
      kind: "RESULT",
      title: "Jonas verliert 3 Zähne!",
      reason: "Schlag trifft Täuschung.",
      winner: 0,
    });
    const over = momentAt(100 + feint.showSteps);
    expect(round.readBreak?.(over, names)).toBeUndefined();
    expect(round.describePawn(0, momentAt(105))).toBe("schlägt zu");
    expect(round.describePawn(1, momentAt(105))).toBe("zeigt ins Leere");
    expect(round.describePawn(1, momentAt(200))).toBe("überlegt");
    const ranking = momentAt(200, { phase: "RANKING" });
    expect(round.describePawn(1, ranking)).toBe("noch 3 Zähne");
    const lines = pairs.map(([first, second]) =>
      describeExchange(exchangeOf(first, second), names),
    );
    expect(lines.every((line) => line.length > 5 && line.length < 45)).toBe(
      true,
    );
    expect(new Set(lines).size).toBeGreaterThan(7);
  });

  test("everybody hears why it is over", () => {
    const names = ["Mia", "Jonas"];
    const tell = (details: Partial<FeintDetails>) => {
      const all = { ...watch.details, ...details };
      return describeBite(all, 1000, names);
    };
    const [first] = log as [FeintExchange];
    expect(tell({})).toMatchObject({ kind: "RESULT" });
    const second = { ...first, step: 200 };
    expect(tell({ log: [first, second], winner: 0 })).toEqual({
      kind: "END",
      title: "Mia gewinnt!",
      reason: "Mia hat noch 6 Zähne, Jonas keinen.",
      winner: 0,
    });
    const nothing: FeintExchange = {
      step: 100,
      moves: ["BLOCK", "BLOCK"],
      losses: [0, 0],
    };
    expect(tell({ log: [nothing], winner: 1 })).toMatchObject({
      title: "Jonas gewinnt!",
      reason: "Gleich viele Zähne. Das Los entscheidet.",
    });
    // Two teeth can be gone with a single blow.
    const third = { ...first, losses: [0, 1] } as const;
    expect(tell({ log: [first, third] })).toMatchObject({
      outlook: "Jetzt kann es vorbei sein.",
    });
  });
});
