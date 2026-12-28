import { stepMs, type Pawn } from "../shared/movement.ts";
import { Delays, Pace } from "./pace.ts";

/** Between two snapshots, there has to be a next one to move towards. */
const stepsBetweenSnapshots = 2;

/**
 * Shows the other pawns about 100 ms in the past, where they really were. That
 * way they move evenly, although snapshots arrive unevenly.
 */
export class Playback {
  readonly #pace = new Pace();
  readonly #delays = new Delays();
  /** Starts with the last snapshot that is already over. */
  #snapshots: { step: number; pawns: readonly Pawn[] }[] = [];

  /** The step that is currently shown. */
  get step(): number {
    return Math.max(this.#snapshots[0]?.step ?? 0, this.#pace.step);
  }

  receive(step: number, pawns: readonly Pawn[], now: number): void {
    this.#snapshots.push({ step, pawns });
    this.#delays.add(now / stepMs - step);
  }

  advance(now: number): void {
    const newest = this.#snapshots.at(-1);
    const delay = this.#delays.longest;
    if (!newest || delay === undefined) return;
    const goal = now / stepMs - delay - stepsBetweenSnapshots;
    // If the next snapshot is late, everybody stops for a moment. Going on
    // blindly would show them where they never were.
    this.#pace.advance(now, goal, newest.step);
    const current = this.#snapshots.findLastIndex(
      ({ step }) => step <= this.#pace.step,
    );
    this.#snapshots = this.#snapshots.slice(Math.max(0, current));
  }

  show(): Pawn[] {
    const [before, after = before] = this.#snapshots;
    if (!before || !after) return [];
    const length = Math.max(1, after.step - before.step);
    const progress = (this.step - before.step) / length;
    return before.pawns.map((pawn, index) =>
      blendPawns(pawn, after.pawns[index] ?? pawn, progress),
    );
  }
}

/** In meters. Nobody falls that far between two snapshots. */
const largestMove = 6;

/** Between two steps, only the position changes evenly. */
export function blendPawns(before: Pawn, after: Pawn, progress: number): Pawn {
  // Whoever was put somewhere else does not fly there.
  if (Math.abs(after.y - before.y) > largestMove) {
    return progress < 1 ? before : after;
  }
  const blend = (from: number, to: number) => from + (to - from) * progress;
  return {
    ...after,
    x: blend(before.x, after.x),
    y: blend(before.y, after.y),
    z: blend(before.z, after.z),
  };
}
