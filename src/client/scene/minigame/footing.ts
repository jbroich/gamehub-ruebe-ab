import type { Pawn } from "../../../shared/movement.ts";
import type { Moment } from "../../minigames/moment.ts";

/** Slow enough that nobody sees it, but not standing. */
const hardlyFalling = -0.001;
/** In steps. So long, a pawn rests at the top of a jump at most. */
const topSteps = 1.5;

interface Stand {
  velocityY: number;
  /** When it was at the top of its last jump. */
  topStep: number;
  ground: number;
}

/**
 * What everybody stands on. A pawn alone does not tell: it rests while it stands
 * on a crate or a ramp, but also for one step at the top of every jump. Whoever
 * takes one for the other lets figures hang in the air above their crate, or
 * land for a moment in the middle of a jump.
 */
export class Footing {
  readonly #stands: Stand[] = [];

  /**
   * Has to see every moment that is drawn.
   * @returns the same moment, except that whoever is at the top of a jump still
   * moves. With that, a pawn whose `velocityY` is 0 always stands on something.
   */
  follow(moment: Moment): Moment {
    let isChanged = false;
    const pawns = moment.pawns.map((pawn, position) => {
      if (!this.#isAtTop(position, pawn, moment.step)) return pawn;
      isChanged = true;
      return { ...pawn, velocityY: hardlyFalling };
    });
    return isChanged ? { ...moment, pawns } : moment;
  }

  /** How high the ground is that somebody stands on, or came from. */
  groundOf(position: number): number {
    return this.#stands[position]?.ground ?? 0;
  }

  #isAtTop(position: number, pawn: Pawn, step: number): boolean {
    const { y, velocityY } = pawn;
    const stand = (this.#stands[position] ??= {
      velocityY: 0,
      topStep: -Infinity,
      ground: 0,
    });
    const isResting = velocityY === 0;
    if (isResting && stand.velocityY > 0) stand.topStep = step;
    stand.velocityY = velocityY;
    const isAtTop =
      isResting && y > 0 && Math.abs(step - stand.topStep) < topSteps;
    // Whoever jumps down from a ramp leaves its height behind.
    stand.ground = isResting && !isAtTop ? y : Math.min(stand.ground, y);
    return isAtTop;
  }
}
