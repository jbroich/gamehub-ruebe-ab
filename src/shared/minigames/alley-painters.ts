// Gassenmaler: everybody drags a leaking bucket through an alley and leaves a
// trail in their own color. Whoever has colored most of it in the end wins. A
// shove empties the own bucket over somebody: the victim slides through the
// puddle, and drips in the color of whoever shoved for a while. So for these
// seconds, they paint for somebody else, and cannot do anything about it. But
// until it is full again, an empty bucket leaves no trail, whether it has hit
// anybody or not, and a shove with an empty one is only a shove.

import {
  type Arena,
  createPawn,
  type Input,
  type MovePawns,
  movePawns,
  type Pawn,
  stepsPerSecond,
} from "../movement.ts";
import type { Place } from "./circle.ts";
import { growField } from "./field-size.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";
import { findShover } from "./shove-watch.ts";

/** Every number of the rules. Lengths are in meters. */
export const alleyPainters = {
  /** The alley is divided into squares of this size, and each has one color. */
  cell: 0.25,
  /** So far around somebody, their bucket leaks. */
  trailRadius: 0.45,
  /** The same for somebody over whom a bucket was just emptied. */
  puddleRadius: 0.85,
  /** For so long after that, they still drip. */
  smearSteps: 1.6 * stepsPerSecond,
  /** How long it takes until a bucket is full again after a shove. */
  refillSteps: 1.6 * stepsPerSecond,
  /** So much longer if somebody shoves with an empty one. */
  drySteps: 10,
  /** So long after somebody began to shove, they may still hit. */
  pourSteps: 5,
  /** Compared to walking without a bucket. */
  pace: 0.84,
  lastStep: 34 * stepsPerSecond,
  /** So often, pages hear how the whole alley looks. */
  reportSteps: stepsPerSecond,
} as const;

/** Whose color somebody is covered in, and for how many more steps. */
export interface Smear {
  readonly by: number;
  readonly steps: number;
}

type PainterPawn = Pawn & {
  readonly smear?: Smear;
  /** For how many more steps its bucket is empty. */
  readonly emptySteps?: number;
};

/** How the whole alley looked after a step, see `Floor.pack`. */
export interface FloorReport {
  readonly step: number;
  readonly cells: string;
}

/** What pages have to know. */
export interface AlleyPaintersDetails {
  readonly figureCount: number;
  readonly report: FloorReport;
  readonly isOver?: true;
}

export function findSmear(pawn: Pawn | undefined): Smear | undefined {
  return (pawn as PainterPawn | undefined)?.smear;
}

/** For how many more steps nothing leaks out of the own bucket. */
export function findEmptySteps(pawn: Pawn | undefined): number {
  return (pawn as PainterPawn | undefined)?.emptySteps ?? 0;
}

/** In whose color a pawn leaves its trail right now, if it leaves any. */
export function findPainter(pawn: Pawn, position: number): number | undefined {
  const smear = findSmear(pawn);
  if (smear) return smear.by;
  return findEmptySteps(pawn) > 0 ? undefined : position;
}

/** The sides of the alley always lie between two squares. */
export function findAlley(figureCount: number) {
  const { halfWidth, halfDepth } = growField(
    { halfWidth: 6, halfDepth: 4.2 },
    figureCount,
  );
  const { cell } = alleyPainters;
  const fit = (half: number) => (Math.round((2 * half) / cell) * cell) / 2;
  return { halfWidth: fit(halfWidth), halfDepth: fit(halfDepth) };
}

/** Two squares fit into one of these letters. */
const letters =
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_";
/** Nobody, or one of six. */
const colorCount = 7;

/**
 * Which color every square of the alley has. The server and every page paint
 * their own one, by nothing but where everybody walks. Once per second, a report
 * of the server puts right whatever a page has missed.
 */
export class Floor {
  readonly columns: number;
  readonly rows: number;
  readonly halfWidth: number;
  readonly halfDepth: number;
  /** Row by row from the back. 0 for bare stones, or a position plus one. */
  readonly colors: Uint8Array;
  /** Goes up whenever a color has changed. */
  version = 0;
  /** In which step each square was painted. */
  readonly #steps: Float32Array;

  constructor(figureCount: number) {
    const { halfWidth, halfDepth } = findAlley(figureCount);
    this.halfWidth = halfWidth;
    this.halfDepth = halfDepth;
    this.columns = Math.round((2 * halfWidth) / alleyPainters.cell);
    this.rows = Math.round((2 * halfDepth) / alleyPainters.cell);
    this.colors = new Uint8Array(this.columns * this.rows);
    this.#steps = new Float32Array(this.colors.length).fill(-1);
  }

  /** The number of the square at a place, or -1 besides the alley. */
  findCell(x: number, z: number): number {
    const column = Math.floor((x + this.halfWidth) / alleyPainters.cell);
    const row = Math.floor((z + this.halfDepth) / alleyPainters.cell);
    const isInside =
      column >= 0 && row >= 0 && column < this.columns && row < this.rows;
    return isInside ? row * this.columns + column : -1;
  }

  /**
   * Paints everything that somebody passes on a straight way. It does not matter
   * into how many pieces a way is cut, so a page may do this for every frame.
   * Whatever was painted later stays as it is.
   */
  paint(
    from: Place,
    to: Place,
    { radius, by, step }: { radius: number; by: number; step: number },
  ): void {
    const { cell } = alleyPainters;
    const indexOf = (value: number, half: number, most: number) =>
      Math.min(most, Math.max(0, Math.floor((value + half) / cell)));
    const { halfWidth, halfDepth, columns, rows, colors } = this;
    const left = Math.min(from.x, to.x) - radius;
    const right = Math.max(from.x, to.x) + radius;
    const back = Math.min(from.z, to.z) - radius;
    const front = Math.max(from.z, to.z) + radius;
    const [wayX, wayZ] = [to.x - from.x, to.z - from.z];
    const length = wayX * wayX + wayZ * wayZ;
    const lastRow = indexOf(front, halfDepth, rows - 1);
    const lastColumn = indexOf(right, halfWidth, columns - 1);
    const firstColumn = indexOf(left, halfWidth, columns - 1);
    for (let row = indexOf(back, halfDepth, rows - 1); row <= lastRow; row++) {
      const z = (row + 0.5) * cell - halfDepth - from.z;
      for (let column = firstColumn; column <= lastColumn; column++) {
        const x = (column + 0.5) * cell - halfWidth - from.x;
        const along = length > 0 ? (x * wayX + z * wayZ) / length : 0;
        const share = Math.min(1, Math.max(0, along));
        const [missingX, missingZ] = [x - wayX * share, z - wayZ * share];
        const distance = missingX * missingX + missingZ * missingZ;
        if (distance > radius * radius) continue;
        const index = row * columns + column;
        if ((this.#steps[index] ?? 0) > step) continue;
        this.#steps[index] = step;
        if (colors[index] === by + 1) continue;
        colors[index] = by + 1;
        this.version++;
      }
    }
  }

  /** How many squares everybody has, by position. */
  count(figureCount: number): number[] {
    return countCells(this.colors, figureCount);
  }

  /** The whole alley in a short text. */
  pack(): string {
    let text = "";
    for (let index = 0; index < this.colors.length; index += 2) {
      const first = this.colors[index] ?? 0;
      text += letters[first * colorCount + (this.colors[index + 1] ?? 0)];
    }
    return text;
  }

  /** Believes a report, except for what was painted after it. */
  learn({ step, cells }: FloorReport): void {
    unpackCells(cells).forEach((color, index) => {
      if (index >= this.colors.length) return;
      if ((this.#steps[index] ?? 0) > step) return;
      if (this.colors[index] === color) return;
      this.colors[index] = color;
      this.version++;
    });
  }
}

/** How much of the alley everybody has according to a report, from 0 to 1. */
export function findShares(
  { cells }: FloorReport,
  figureCount: number,
): number[] {
  const colors = unpackCells(cells);
  return countCells(colors, figureCount).map((count) => count / colors.length);
}

function countCells(colors: Iterable<number>, figureCount: number): number[] {
  const counts = Array<number>(figureCount + 1).fill(0);
  for (const color of colors) counts[color] = (counts[color] ?? 0) + 1;
  return counts.slice(1);
}

function unpackCells(cells: string): number[] {
  return [...cells].flatMap((letter) => {
    const pair = letters.indexOf(letter);
    return [Math.floor(pair / colorCount), pair % colorCount];
  });
}

/** Lets one pawn leave its trail between two moments. */
export function leaveTrail(
  floor: Floor,
  position: number,
  before: Pawn,
  pawn: Pawn,
  step: number,
): void {
  const { puddleRadius, trailRadius } = alleyPainters;
  const by = findPainter(pawn, position);
  if (by === undefined) return;
  // Whoever was just hit slides through a whole bucket of paint.
  const isSliding = pawn.staggerSteps > 0 && by !== position;
  const radius = isSliding ? puddleRadius : trailRadius;
  floor.paint(before, pawn, { radius, by, step });
}

/** Runs on both sides. Nobody jumps with a full bucket. */
export function createAlleyMove(figureCount: number): MovePawns {
  const arena: Arena = { ...findAlley(figureCount), edge: "WALL" };
  return (pawns, inputs) => {
    const moved = movePawns(pawns, inputs.map(carryBucket), arena);
    const empty = moved.map((pawn, position) =>
      countEmptySteps(pawns[position], pawn),
    );
    return moved.map((pawn, position) => {
      const smear = findNextSmear(pawns[position], pawn, empty);
      const emptySteps = empty[position] ?? 0;
      return {
        ...pawn,
        ...(smear && { smear }),
        ...(emptySteps > 0 && { emptySteps }),
      };
    });
  };
}

function carryBucket(input: Input): Input {
  const length = Math.sqrt(input.x * input.x + input.z * input.z);
  const pace = alleyPainters.pace / Math.max(1, length);
  return { ...input, x: input.x * pace, z: input.z * pace, jump: false };
}

function findNextSmear(
  before: Pawn | undefined,
  pawn: Pawn,
  empty: readonly number[],
): Smear | undefined {
  const by = findShover(before, pawn);
  if (by !== undefined && hasJustPoured(empty[by] ?? 0)) {
    return { by, steps: alleyPainters.smearSteps };
  }
  const smear = findSmear(before);
  return smear && smear.steps > 1
    ? { by: smear.by, steps: smear.steps - 1 }
    : undefined;
}

function countEmptySteps(before: Pawn | undefined, pawn: Pawn): number {
  const { refillSteps, drySteps } = alleyPainters;
  const left = findEmptySteps(before);
  // It only ever goes up when somebody shoves.
  const hasShoved =
    pawn.shoveCoolDownSteps > (before?.shoveCoolDownSteps ?? 0) + 1;
  if (hasShoved) return refillSteps + (left > 0 ? drySteps : 0);
  return Math.max(0, left - 1);
}

/** Whether there was paint in the bucket of somebody who shoves right now. */
function hasJustPoured(emptySteps: number): boolean {
  const { refillSteps, pourSteps } = alleyPainters;
  return emptySteps <= refillSteps && emptySteps > refillSteps - pourSteps;
}

/** In two rows, and everybody has about the same way to the sides. */
export function createAlleyPawns(figureCount: number): Pawn[] {
  const { halfWidth, halfDepth } = findAlley(figureCount);
  const columns = Math.ceil(figureCount / 2);
  return Array.from({ length: figureCount }, (_, position) => {
    const column = position % columns;
    const isBack = position < columns;
    const inRow = isBack ? columns : figureCount - columns;
    const x = ((column + 0.5) / inRow - 0.5) * 2 * halfWidth * 0.86;
    return createPawn(x, (isBack ? -0.5 : 0.5) * halfDepth);
  });
}

export function createAlleyPaintersRules({
  figureCount,
}: Pick<MinigameStart, "figureCount">): MinigameRules & {
  readonly floor: Floor;
  readonly details: AlleyPaintersDetails;
} {
  const floor = new Floor(figureCount);
  const move = createAlleyMove(figureCount);
  let details: AlleyPaintersDetails = {
    figureCount,
    report: { step: 0, cells: floor.pack() },
  };

  function report(step: number): void {
    details = { figureCount, report: { step, cells: floor.pack() } };
  }

  return {
    floor,
    pawns: createAlleyPawns(figureCount),
    get details() {
      return details;
    },
    step(pawns, inputs, step) {
      const moved = move(pawns, inputs, step);
      if (details.isOver) return moved;
      for (let count = 0; count < figureCount; count++) {
        // If two of them want the same stone, everybody is the last one in turn.
        const position = (step + count) % figureCount;
        const [before, pawn] = [pawns[position], moved[position]];
        if (before && pawn) leaveTrail(floor, position, before, pawn, step);
      }
      const { lastStep, reportSteps } = alleyPainters;
      if (step % reportSteps === 0 || step >= lastStep) report(step);
      if (step >= lastStep) details = { ...details, isOver: true };
      return moved;
    },
    get isOver() {
      return details.isOver === true;
    },
    rank() {
      const counts = floor.count(figureCount);
      return [...new Set(counts)]
        .toSorted((one, other) => other - one)
        .map((most) =>
          [...counts.keys()].filter((position) => counts[position] === most),
        );
    },
  };
}
