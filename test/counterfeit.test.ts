import { describe, expect, test } from "vitest";
import {
  counterfeit,
  createCounterfeitRules,
  createSeatedPawns,
  findSeatWidth,
  flaws,
  type Note,
} from "../src/shared/minigames/counterfeit.ts";
import { packPawn, unpackPawn } from "../src/shared/messages.ts";
import {
  bodyRadius,
  idle,
  type Input,
  type Pawn,
  stepsPerSecond,
} from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { Desk } from "../src/client/minigames/counterfeit/desk.ts";

const { goal, flipSteps, penaltySteps, sortSteps, firstNoteAt, bundles } =
  counterfeit;
const range = (count: number) => Array.from({ length: count }, (_, i) => i);
const left: Input = { ...idle, x: -1 };
const right: Input = { ...idle, x: 1 };
const sort = (note: Note) => (note.flaw ? left : right);
const sortWrongly = (note: Note) => (note.flaw ? right : left);

function start(figureCount = 2, seed = 1) {
  const rules = createCounterfeitRules({
    figureCount,
    random: createRandom(seed),
  });
  let pawns: readonly Pawn[] = rules.pawns;
  let step = 0;
  return {
    rules,
    get pawns() {
      return pawns;
    },
    get step() {
      return step;
    },
    noteOf: (position: number) => rules.privateDetailsFor(position).note,
    pass(count: number, inputs: readonly Input[] = []) {
      for (; count > 0; count--) pawns = rules.step(pawns, inputs, ++step);
    },
    /** Lets everybody decide as soon as their note lies there. */
    decide(choices: readonly ((note: Note) => Input)[]) {
      const inputs = range(figureCount).map((position) => {
        const { note } = rules.privateDetailsFor(position);
        const choose = choices[position];
        const isReady = note && step + 1 >= note.shownAt;
        return isReady && choose ? choose(note) : idle;
      });
      this.pass(1, inputs);
      this.pass(1);
    },
  };
}

/** Lets everybody sort without any mistake, and writes down what they got. */
function collectNotes(figureCount: number, seed: number, count: number) {
  const game = start(figureCount, seed);
  const collected: Note[][] = range(figureCount).map(() => []);
  const limit = Math.min(count, goal);
  while ((collected[0]?.length ?? 0) < limit && !game.rules.isOver) {
    for (const position of range(figureCount)) {
      const note = game.noteOf(position);
      const known = collected[position];
      if (note && known?.at(-1)?.number !== note.number) known?.push(note);
    }
    game.decide(range(figureCount).map(() => sort));
  }
  return collected;
}

describe("the notes", () => {
  test("are equally hard for everybody, but in another order", () => {
    let sameOrderCount = 0;
    for (const seed of range(30)) {
      const [one = [], other = []] = collectNotes(2, seed, goal);
      let from = 0;
      for (const [index, { noteCount, fakeCount, flawCount }] of bundles
        .slice(0, 2)
        .entries()) {
        const kinds = [one, other].map((notes) =>
          notes.slice(from, from + noteCount).map(({ flaw }) => flaw ?? "REAL"),
        );
        const [first = [], second = []] = kinds;
        expect(first.toSorted()).toEqual(second.toSorted());
        const fakes = first.filter((kind) => kind !== "REAL");
        expect(fakes).toHaveLength(fakeCount);
        expect(new Set(fakes).size).toBe(fakeCount);
        const possible: readonly string[] = flaws.slice(0, flawCount);
        for (const fake of fakes) expect(possible).toContain(fake);
        if (index === 1 && first.join() === second.join()) sameOrderCount++;
        from += noteCount;
      }
    }
    expect(sameOrderCount).toBeLessThan(4);
  });

  test("reach only their own player, a moment before they are turned", () => {
    const game = start(3);
    const known: number[] = [];
    for (const _ of range(firstNoteAt + 20)) {
      game.pass(1);
      const text = JSON.stringify(game.rules.details);
      expect(text).not.toContain("flaw");
      expect(text).not.toContain("shownAt");
      if (game.noteOf(0)) known.push(game.step);
      for (const position of range(3)) {
        const secrets = game.rules.privateDetailsFor(position);
        expect(secrets.position).toBe(position);
        expect(secrets.note?.number ?? 0).toBe(0);
      }
    }
    expect(known[0]).toBe(firstNoteAt - flipSteps);
  });

  test("are no secret from how the others look or what they get", () => {
    // The same round twice, except for the notes.
    const watch = (seed: number) => {
      const draw = createRandom(7);
      const secret = createRandom(seed);
      let drawn = 0;
      const rules = createCounterfeitRules({
        figureCount: 3,
        // The first three numbers decide who sits where.
        random: () => (drawn++ < 3 ? draw() : secret()),
      });
      let pawns: readonly Pawn[] = rules.pawns;
      const notes = new Set<string>();
      const seen = range(200).map((step) => {
        pawns = rules.step(pawns, [], step + 1);
        for (const position of range(3)) {
          const { note } = rules.privateDetailsFor(position);
          notes.add(JSON.stringify(note));
        }
        return JSON.stringify([rules.details, pawns]);
      });
      return { seen, notes };
    };
    const [one, other] = [watch(1), watch(3)];
    expect(one.notes).not.toEqual(other.notes);
    expect(one.seen).toEqual(other.seen);
  });
});

describe("sorting", () => {
  test("counts for whoever is right, and the next note follows", () => {
    const game = start(2);
    game.pass(firstNoteAt - 1);
    const note = game.noteOf(0);
    if (!note) throw new Error("There is no note");
    game.pass(1, [sort(note)]);
    const { counts, sortings } = game.rules.details;
    expect(counts).toEqual([1, 0]);
    const side = note.flaw ? -1 : 1;
    expect(sortings).toEqual([
      { step: game.step, side, isRight: true },
      undefined,
    ]);
    expect(game.pawns[0]?.facingX).toBe(side);
    // It already arrives, but nobody can throw it yet.
    expect(game.noteOf(0)).toMatchObject({
      number: 1,
      shownAt: game.step + flipSteps,
    });
  });

  test("costs time for whoever is wrong", () => {
    const game = start(2);
    game.pass(firstNoteAt);
    const note = game.noteOf(0);
    if (!note) throw new Error("There is no note");
    game.pass(1, [sortWrongly(note)]);
    expect(game.rules.details.counts).toEqual([0, 0]);
    expect(game.rules.details.sortings[0]?.isRight).toBe(false);
    expect(game.pawns[0]?.staggerSteps).toBe(penaltySteps);
    expect(game.noteOf(0)).toBeUndefined();
    const failedAt = game.step;
    while (!game.noteOf(0)) game.pass(1);
    expect(game.step).toBe(failedAt + penaltySteps);
    expect(game.noteOf(0)?.shownAt).toBe(failedAt + penaltySteps + flipSteps);
    expect(game.pawns[0]?.staggerSteps).toBe(0);
  });

  test("takes a new press for every note, once it can be seen", () => {
    const game = start(2);
    // Holding a key from the beginning throws nothing at all.
    game.pass(firstNoteAt + 30, [right, idle]);
    expect(game.rules.details.sortings).toEqual([undefined, undefined]);
    game.pass(1);
    // A press while the note is still face down does nothing, either.
    game.decide([sort]);
    expect(game.rules.details.counts[0]).toBe(1);
    game.pass(sortSteps);
    const before = game.rules.details.sortings[0];
    const isFaceDown = game.step + 1 < (game.noteOf(0)?.shownAt ?? 0);
    if (isFaceDown) game.pass(1, [right]);
    expect(game.rules.details.sortings[0]).toEqual(before);
  });

  test("by guessing is slower than looking closely", () => {
    const game = start(2);
    let lookedAt = 0;
    const random = createRandom(5);
    while (!game.rules.isOver) {
      const note = game.noteOf(1);
      const isSeen = note && game.step + 1 >= note.shownAt + 40;
      if (isSeen) lookedAt = note.number;
      const isDue = note?.number === lookedAt && isSeen;
      game.decide([
        () => (random() < 0.5 ? left : right),
        (one) => (isDue ? sort(one) : idle),
      ]);
    }
    expect(game.rules.rank()).toEqual([[1], [0]]);
  });
});

describe("the end", () => {
  test("comes when somebody has enough, and the others rank behind", () => {
    const game = start(4);
    while (!game.rules.isOver) {
      const isLate = game.step % 90 < 60;
      const never = () => idle;
      game.decide([isLate ? never : sort, sort, never, sort]);
    }
    const { counts } = game.rules.details;
    expect(counts[1]).toBe(goal);
    expect(counts[3]).toBe(goal);
    expect(game.rules.rank()).toEqual([[1, 3], [0], [2]]);
    // Nobody gets anything new to think about.
    expect(range(4).map(game.noteOf)).toEqual(range(4).map(() => undefined));
  });

  test("comes in any case", () => {
    const game = start(3);
    game.pass(counterfeit.longestSteps - 1);
    expect(game.rules.isOver).toBe(false);
    game.pass(1);
    expect(game.rules.isOver).toBe(true);
    expect(game.rules.rank()).toEqual([[0, 1, 2]]);
    expect(counterfeit.longestSteps / stepsPerSecond).toBeLessThan(60);
  });

  test("equal counts go to whoever had them first", () => {
    const game = start(3);
    game.pass(firstNoteAt);
    game.decide([() => idle, sort]);
    game.decide([sort]);
    game.pass(counterfeit.longestSteps);
    expect(game.rules.rank()).toEqual([[1], [0], [2]]);
  });
});

test("a page comes to the same result, except for mistakes", () => {
  const rules = createCounterfeitRules({
    figureCount: 2,
    random: createRandom(4),
  });
  const desk = new Desk(rules.details, rules.privateDetailsFor(0));
  const random = createRandom(9);
  let here: readonly Pawn[] = rules.pawns;
  let there: readonly Pawn[] = createSeatedPawns(rules.details.places);
  for (const passed of range(900)) {
    const inputs = [random() < 0.1 ? left : random() < 0.1 ? right : idle];
    here = rules.step(here, inputs, passed + 1);
    there = desk.move(there, inputs, passed + 1);
    desk.update(rules.details, rules.privateDetailsFor(0));
    const [own] = here;
    const [predicted] = there;
    // Only the server knows which notes are fake.
    expect({ ...predicted, staggerSteps: 0 }).toEqual({
      ...own,
      staggerSteps: 0,
    });
    there = here.map((pawn) => unpackPawn(packPawn(pawn)));
  }
  expect(rules.details.counts[0]).toBeGreaterThan(2);
});

test.each([2, 3, 4, 5, 6])("%i figures sit next to each other", (count) => {
  const pawns = createSeatedPawns(range(count));
  pawns.forEach(({ x }, index) => {
    expect(x).toBeCloseTo(-(pawns.at(-1 - index)?.x ?? 0));
    const before = pawns[index - 1];
    if (before) expect(x - before.x).toBeCloseTo(findSeatWidth(count));
  });
  expect(findSeatWidth(count)).toBeGreaterThan(3 * bodyRadius);
});
