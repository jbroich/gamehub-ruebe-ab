import type { ContestView } from "../../../shared/contest.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import { countPaid, planCoins } from "./coins.ts";
import type { FinaleMoment } from "./finale-moment.ts";
import { type FinalePlan, planFinale } from "./plan.ts";

/** A cue of the plan: everything that begins at a certain time. */
export type Cue = {
  [Key in keyof FinalePlan]: Key extends `${string}At` ? Key : never;
}[keyof FinalePlan];

/**
 * The clock of the end. The server only says once that a game is decided, so the
 * page counts on its own from there. Pictures, texts and sounds all ask here.
 */
export class FinaleShow {
  readonly #readClock: () => number;
  #show: (Omit<FinaleMoment, "seconds"> & { startedAt: number }) | undefined;

  /** @param readClock In milliseconds, the one `receivedAt` comes from. */
  constructor(readClock: () => number = () => performance.now()) {
    this.#readClock = readClock;
  }

  /** Has to be called with every view. Only the first one of the end counts. */
  follow(contest: ContestView, receivedAt: number): void {
    if (this.#show || contest.phase !== "RANKING") return;
    const { figures, ranking = [], prizes = [] } = contest;
    const { remainingMs, finaleSteps } = contest;
    const totalMs = finaleSteps
      ? (finaleSteps / stepsPerSecond) * 1000
      : remainingMs;
    // Whoever comes late joins in the middle.
    const missedMs = Math.max(0, totalMs - remainingMs);
    const plan = planFinale(totalMs / 1000);
    this.#show = {
      startedAt: receivedAt - missedMs,
      plan,
      coins: planCoins(prizes, plan.payingSeconds),
      groups: ranking.map((group) =>
        group.map((figure) => figures.indexOf(figure)),
      ),
    };
  }

  /** Nothing while the game is still running. */
  get moment(): FinaleMoment | undefined {
    if (!this.#show) return undefined;
    const { startedAt, ...rest } = this.#show;
    const seconds = Math.max(0, (this.#readClock() - startedAt) / 1000);
    return { seconds, ...rest };
  }

  hasReached(cue: Cue): boolean {
    const { moment } = this;
    return moment !== undefined && moment.seconds >= moment.plan[cue];
  }

  /** How much of their prize somebody has got by now. */
  countPaid(position: number): number {
    if (!this.moment) return 0;
    const { seconds, plan, coins } = this.moment;
    return countPaid(coins, position, seconds - plan.paidAt);
  }
}
