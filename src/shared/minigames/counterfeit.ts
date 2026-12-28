// Falschgeld: everybody has a stack of banknotes in front of them. Fakes go to
// the left, real ones to the right, and whoever has sorted enough first wins.

import {
  createPawn,
  stepsPerSecond,
  type Input,
  type MovePawns,
  type Pawn,
} from "../movement.ts";
import { drawFrom, drawInteger, type Random } from "../random.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";

/** What can be wrong with a note, from what jumps out at you to what does not. */
export const flaws = [
  "TONGUE",
  "SEAL",
  "MOUSTACHE",
  "STRIP",
  "NUMBER",
  "MONOCLE",
  "NAME",
  "WORD",
] as const;
export type Flaw = (typeof flaws)[number];

/** Every number of the rules. Times are in steps. */
export const counterfeit = {
  /** So many notes have to end up on the right side. */
  goal: 16,
  /** Until a hand is back from throwing a note away. */
  sortSteps: 8,
  /** Until the next note lies there, face up. */
  flipSteps: 10,
  /** The price of a mistake. Guessing has to be slower than looking. */
  penaltySteps: 54,
  /** The first note comes once everybody can see it behind the "Los!". */
  firstNoteAt: 24,
  /** Whoever has more by then wins. Nobody should have to wait any longer. */
  longestSteps: 48 * stepsPerSecond,
  /** Everybody gets the same notes, a few at a time, in an order of their own. */
  bundles: [
    { noteCount: 5, fakeCount: 2, flawCount: 3 },
    { noteCount: 6, fakeCount: 3, flawCount: 6 },
    { noteCount: 7, fakeCount: 3, flawCount: 8 },
    { noteCount: 6, fakeCount: 3, flawCount: 8 },
  ],
  /** Between two figures at the table, in meters. */
  seatWidths: [
    { mostFigures: 4, width: 2.5 },
    { mostFigures: 6, width: 1.95 },
  ],
} as const;

/** Stains and folds. Every note has some, and they say nothing at all. */
export const wearCount = 4;

/** One banknote, as it can be seen. */
export interface Note {
  /** Counted from 0, for every player on their own. */
  readonly number: number;
  /** In this step, it lies there face up. */
  readonly shownAt: number;
  /** Missing if there is nothing wrong with it. */
  readonly flaw?: Flaw;
  /** Which stains it has, below `wearCount`. */
  readonly wear: number;
}

/** What became of the last note of somebody. Everybody can see that. */
export interface Sorting {
  readonly step: number;
  /** -1 for the fakes on the left, 1 for the real ones on the right. */
  readonly side: 1 | -1;
  readonly isRight: boolean;
}

/** What everybody knows. Nothing in here says which notes are fake. */
export interface CounterfeitDetails {
  /** Who sits where, in the order of the pawns. */
  places: readonly number[];
  /** How many notes everybody has on the right side. */
  counts: readonly number[];
  sortings: readonly (Sorting | undefined)[];
}

/**
 * What only the player knows whose note it is.
 *
 * It arrives a third of a second before it is turned over, so that a slow
 * connection costs nobody any time, and no note after it is known by then. What
 * nobody can prevent: a page has to draw the note, so whoever changes their page
 * can let it look for the mistake. Nothing smaller than the finished picture
 * would help against that, and even pictures can be compared.
 */
export interface CounterfeitSecrets {
  /** Whose they are, by the position of the pawn. */
  readonly position: number;
  readonly note?: Note;
}

export function findSeatWidth(figureCount: number): number {
  const { seatWidths } = counterfeit;
  const fitting = seatWidths.find(
    ({ mostFigures }) => mostFigures >= figureCount,
  );
  if (!fitting) throw new RangeError(`No table has room for ${figureCount}`);
  return fitting.width;
}

export function createSeatedPawns(places: readonly number[]): Pawn[] {
  const width = findSeatWidth(places.length);
  const middle = (places.length - 1) / 2;
  return places.map((place) => createPawn((place - middle) * width, 0));
}

/** How many more steps a hand is busy, or 1 as long as the key is down. */
const busyStepsOf = (pawn: Pawn) => pawn.shoveCoolDownSteps;

/** Whether a hand has just thrown a note to one side. */
export function isSorting(pawn: Pawn): boolean {
  return busyStepsOf(pawn) > 1;
}

/**
 * Nobody leaves their seat. All that happens is that a new press of a key throws
 * a note to the left or to the right, if there is one. Pages predict that, but
 * whether it was right, they have to be told.
 * @param isReady Whether the note of somebody can be seen in this step.
 */
export function throwNotes(
  pawns: readonly Pawn[],
  inputs: readonly Input[],
  isReady: (position: number) => boolean,
): Pawn[] {
  return pawns.map((pawn, position) => {
    const { x } = inputs[position] ?? { x: 0 };
    const isFree = busyStepsOf(pawn) === 0 && pawn.staggerSteps === 0;
    const isThrowing = isFree && x !== 0 && isReady(position);
    // As long as the key is down, the last step does not pass, so that every
    // note needs a press of its own.
    const rest = Math.max(x === 0 ? 0 : 1, busyStepsOf(pawn) - 1);
    const busySteps = isThrowing ? counterfeit.sortSteps : rest;
    const isTurned = busySteps > 1;
    return {
      ...pawn,
      facingX: isThrowing ? Math.sign(x) : isTurned ? pawn.facingX : 0,
      facingZ: isTurned ? 0 : 1,
      shoveCoolDownSteps: busySteps,
      staggerSteps: Math.max(0, pawn.staggerSteps - 1),
    };
  });
}

export interface CounterfeitRules extends MinigameRules {
  readonly details: CounterfeitDetails;
  privateDetailsFor(position: number): CounterfeitSecrets;
}

export function createCounterfeitRules({
  figureCount,
  random,
}: MinigameStart): CounterfeitRules {
  const everybody = Array.from({ length: figureCount }, (_, index) => index);
  const places = shuffle(random, everybody);
  const stacks = createStacks(random, figureCount);
  const { goal, flipSteps, penaltySteps, firstNoteAt } = counterfeit;
  let counts = everybody.map(() => 0);
  /** When everybody got as far as they are now. */
  const reachedAt = everybody.map(() => 0);
  const sortings: (Sorting | undefined)[] = everybody.map(() => undefined);
  const notes = everybody.map((position) =>
    stacks.take(position, 0, firstNoteAt),
  );
  let step = 0;
  let isOver = false;

  function judge(position: number, pawn: Pawn): Pawn {
    const note = notes[position];
    if (!note) return pawn;
    const side = pawn.facingX < 0 ? -1 : 1;
    const isRight = side < 0 === (note.flaw !== undefined);
    sortings[position] = { step, side, isRight };
    const delay = flipSteps + (isRight ? 0 : penaltySteps);
    notes[position] = stacks.take(position, note.number + 1, step + delay);
    if (!isRight) return { ...pawn, staggerSteps: penaltySteps };
    counts = counts.map((count, index) => count + (index === position ? 1 : 0));
    reachedAt[position] = step;
    return pawn;
  }

  const rules = {
    pawns: createSeatedPawns(places),
    get details(): CounterfeitDetails {
      return { places, counts, sortings: [...sortings] };
    },
    privateDetailsFor(position: number): CounterfeitSecrets {
      const note = notes[position];
      const isDealt = note && step >= note.shownAt - flipSteps && !isOver;
      return { position, ...(isDealt && { note }) };
    },
    step: ((pawns, inputs, currentStep) => {
      step = currentStep;
      const isReady = (position: number) =>
        !isOver && step >= (notes[position]?.shownAt ?? Infinity);
      const moved = throwNotes(pawns, inputs, isReady).map((pawn, position) => {
        const before = pawns[position];
        const isNew = isSorting(pawn) && before && !isSorting(before);
        return isNew ? judge(position, pawn) : pawn;
      });
      isOver ||= counts.includes(goal) || step >= counterfeit.longestSteps;
      return moved;
    }) satisfies MovePawns,
    get isOver() {
      return isOver;
    },
    rank() {
      const compare = (one: number, other: number) =>
        (counts[other] ?? 0) - (counts[one] ?? 0) ||
        (reachedAt[one] ?? 0) - (reachedAt[other] ?? 0);
      const groups: number[][] = [];
      for (const index of everybody.toSorted(compare)) {
        const group = groups.at(-1);
        const best = group?.[0];
        if (group && best !== undefined && compare(best, index) === 0) {
          group.push(index);
        } else groups.push([index]);
      }
      return groups;
    },
  };
  return rules;
}

/**
 * Deals the notes. Everybody gets the same bundles, so nobody has it harder, but
 * the order differs: otherwise it would help to look at what the others do.
 */
function createStacks(random: Random, figureCount: number) {
  const { bundles } = counterfeit;
  const stacks: Pick<Note, "flaw">[][] = Array.from(
    { length: figureCount },
    () => [],
  );
  let bundleCount = 0;

  function addBundle(): void {
    const plan = bundles[Math.min(bundleCount++, bundles.length - 1)];
    if (!plan) throw new Error("There are no notes");
    const possible = flaws.slice(0, plan.flawCount);
    const fakes = shuffle(random, possible).slice(0, plan.fakeCount);
    const bundle = Array.from({ length: plan.noteCount }, (_, index) => {
      const flaw = fakes[index];
      return flaw ? { flaw } : {};
    });
    for (const stack of stacks) stack.push(...shuffle(random, bundle));
  }

  return {
    take(position: number, number: number, shownAt: number): Note {
      while (number >= (stacks[position]?.length ?? Infinity)) addBundle();
      const wear = drawInteger(random, 0, wearCount - 1);
      return { number, shownAt, wear, ...stacks[position]?.[number] };
    },
  };
}

/** The same items in any order. */
function shuffle<Item>(random: Random, items: readonly Item[]): Item[] {
  let left = [...items];
  return items.map(() => {
    const drawn = drawFrom(
      random,
      left.map((_, index) => index),
    );
    const item = left[drawn] as Item;
    left = left.filter((_, index) => index !== drawn);
    return item;
  });
}
