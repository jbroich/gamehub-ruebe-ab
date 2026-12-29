import {
  countPoints,
  type Fall,
  isWon,
  type Pallet,
  palletSumo as rules,
} from "../../../shared/minigames/pallet-sumo.ts";
import { hasFallen, type Pawn } from "../../../shared/movement.ts";
import { findFalls } from "../alarm.ts";
import { describeRoundEnd } from "../duel-words.ts";
import type { Happening, RoundBreak, Score } from "../minigame.ts";
import type { Moment } from "../moment.ts";

/**
 * Knows who had to bathe, as soon as everybody has seen it. The server knows it
 * earlier than that: the other one is shown in the past.
 */
export class Falls {
  readonly #pallet: Pallet;
  /** The last break that everybody was warned of, by its step. */
  readonly #warned: number[] = [];

  constructor(pallet: Pallet) {
    this.#pallet = pallet;
  }

  list({ pawns, seenStep }: Pick<Moment, "pawns" | "seenStep">): Fall[] {
    const { falls } = this.#pallet.details;
    return falls.filter(({ step, loser }) => {
      const pawn = pawns[loser];
      return step <= seenStep || (pawn !== undefined && hasFallen(pawn));
    });
  }

  /** A point for every fall of the other one. */
  readScore(position: number, moment: Moment): Score {
    const points = countPoints(this.list(moment));
    return { value: points[position === 0 ? 0 : 1], goal: rules.pointsToWin };
  }

  /** Who got the point, for as long as nobody can do anything. */
  readBreak(moment: Moment, names: readonly string[]): RoundBreak | undefined {
    const falls = this.list(moment);
    const fall = falls.at(-1);
    if (!fall) return undefined;
    const isOver = isWon(falls);
    const stepsPast = moment.seenStep - fall.step;
    const stepsLeft = rules.breakSteps - stepsPast;
    if (!isOver && stepsLeft <= 0) return undefined;
    return describeRoundEnd(
      {
        score: countPoints(falls),
        goal: rules.pointsToWin,
        winner: fall.loser === 0 ? 1 : 0,
        reason: explainFall(fall, names),
        stepsPast,
        next: falls.length + 1,
        ...(!isOver && { stepsLeft }),
      },
      names,
    );
  }

  findHappenings(moment: Moment, before: Moment): Happening[] {
    return [
      ...findFalls(moment, before, "Abgang!"),
      ...this.#findWarnings(moment),
    ];
  }

  /**
   * For whoever stands on what breaks off next. It is too late for that once they
   * are flying already.
   */
  #findWarnings({ phase, pawns, step }: Moment): Happening[] {
    if (phase !== "PLAYING" || this.#pallet.findInterval(step)) return [];
    const { breaks } = this.#pallet.details;
    const next = breaks.find((broken) => broken.step > step);
    if (!next) return [];
    return pawns.flatMap((pawn, position): Happening[] => {
      const isLost = hasFallen(pawn) || pawn.staggerSteps > 0;
      const isSafe = this.#isCarried(pawn, next.step);
      if (isLost || isSafe || this.#warned[position] === next.step) return [];
      this.#warned[position] = next.step;
      return [{ kind: "WARN", position, text: "Knack!" }];
    });
  }

  /** Whether there will still be something below them. */
  #isCarried({ x, z }: Pawn, step: number): boolean {
    const { center, halfWidth, halfDepth } = this.#pallet.arenaAt(step);
    return (
      Math.abs(x - center.x) <= halfWidth && Math.abs(z - center.z) <= halfDepth
    );
  }
}

function explainFall(
  { loser, reason }: Fall,
  names: readonly string[],
): string {
  const name = names[loser] ?? "";
  switch (reason) {
    case "SHOVED":
      return `${names[1 - loser]} schubst ${name} ins Wasser.`;
    case "BROKE":
      return `${name} stand auf dem falschen Brett.`;
    case "FAR":
      return `${name} ist zu weit gelaufen.`;
  }
}
