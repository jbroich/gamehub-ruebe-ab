import type { Pawn } from "../../../shared/movement.ts";
import type { Moment } from "../../minigames/moment.ts";

/** How fast time runs once a game is decided. */
const slowPace = 0.24;

interface Record {
  /** In seconds since the game was decided. */
  readonly at: number;
  readonly moment: Moment;
}

function mixPawns(from: Pawn, to: Pawn, share: number): Pawn {
  const mix = (key: "x" | "y" | "z") =>
    from[key] + (to[key] - from[key]) * share;
  return { ...to, x: mix("x"), y: mix("y"), z: mix("z") };
}

/**
 * Shows what happens after the end of a game more slowly than it happens, so that
 * everybody sees how it was decided. The server goes on at its own pace.
 */
export class SlowMotion {
  #records: Record[] = [];
  #shownAt = 0;

  /**
   * Has to be called for every frame.
   * @param elapsed Since the last frame, in seconds.
   * @returns what to show, and how much time has passed there.
   */
  follow(moment: Moment, elapsed: number): { moment: Moment; elapsed: number } {
    const last = this.#records.at(-1);
    const now = last ? last.at + elapsed : 0;
    this.#records.push({ at: now, moment });
    const passed = elapsed * slowPace;
    this.#shownAt += passed;
    const next = this.#records.findIndex(({ at }) => at >= this.#shownAt);
    const to = this.#records[next];
    const from = this.#records[next - 1] ?? to;
    if (!from || !to) return { moment, elapsed: passed };
    // Nobody asks for what lies before that any more.
    this.#records = this.#records.slice(Math.max(0, next - 1));
    const span = to.at - from.at;
    const share = span > 0 ? (this.#shownAt - from.at) / span : 1;
    const mix = (one: number, other: number) => one + (other - one) * share;
    return {
      elapsed: passed,
      moment: {
        ...to.moment,
        // Whatever the game does to celebrate comes later, and better.
        phase: "PLAYING",
        step: mix(from.moment.step, to.moment.step),
        seenStep: mix(from.moment.seenStep, to.moment.seenStep),
        pawns: to.moment.pawns.map((pawn, position) => {
          const before = from.moment.pawns[position];
          return before ? mixPawns(before, pawn, share) : pawn;
        }),
      },
    };
  }
}
