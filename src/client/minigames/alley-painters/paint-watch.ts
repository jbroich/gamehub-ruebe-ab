import {
  type AlleyPaintersDetails,
  alleyPainters as rules,
  findShares,
  findSmear,
  Floor,
  type FloorReport,
  leaveTrail,
} from "../../../shared/minigames/alley-painters.ts";
import type { Pawn } from "../../../shared/movement.ts";
import type { Moment } from "../moment.ts";

/** After a longer break, nobody knows how somebody got to where they are. */
const longestGap = 6;
/** Only changes of at least so many percent are worth telling. */
const worthTelling = 7;

/** By whom somebody was just covered in paint, if that is new. */
export function findNewSmear(
  before: Pawn | undefined,
  pawn: Pawn,
): number | undefined {
  const [last, smear] = [findSmear(before), findSmear(pawn)];
  const isNew = smear && smear.steps > (last?.steps ?? 0);
  return isNew ? smear.by : undefined;
}

type Clocks = Pick<Moment, "step" | "seenStep">;

/**
 * What a page knows about the paint. It lets everybody leave their trail as they
 * are shown, so nothing about it has to be sent. The reports of the server are
 * about a moment that nobody has seen yet. They wait until it is on the screen.
 */
export class PaintWatch {
  readonly figureCount: number;
  readonly floor: Floor;
  own = -1;
  #isOver = false;
  #waiting: FloorReport | undefined;
  /** From 0 to 1, as the last report says that is on the screen. */
  #shares: readonly number[];
  /** What the numbers on the cards were when they changed the last time. */
  #told: readonly number[];
  #before: (Clocks & { readonly pawns: readonly Pawn[] }) | undefined;

  constructor({ figureCount, report, isOver }: AlleyPaintersDetails) {
    this.figureCount = figureCount;
    this.floor = new Floor(figureCount);
    this.floor.learn(report);
    this.#isOver = isOver === true;
    this.#shares = findShares(report, figureCount);
    this.#told = this.#shares.map((share) => this.#round(share));
  }

  update({ report, isOver }: AlleyPaintersDetails): void {
    this.#isOver = isOver === true;
    this.#waiting = report;
  }

  shareOf(position: number): number {
    return this.#shares[position] ?? 0;
  }

  /** In percent, as exactly as it is written. */
  percentOf(position: number): number {
    return this.#round(this.shareOf(position));
  }

  /**
   * The same, but it stays as it is until it has changed enough. Otherwise, new
   * numbers would fly around all the time. Whoever is ahead always has the
   * largest one.
   */
  toldPercentOf(position: number): number {
    return this.#told[position] ?? 0;
  }

  /** May be called several times for the same moment. */
  follow(moment: Moment): void {
    const before = this.#before;
    if (before?.step === moment.step && before.seenStep === moment.seenStep) {
      return;
    }
    this.#before = moment;
    if (before) {
      moment.pawns.forEach((pawn, position) => {
        this.#paint(position, before, moment, pawn);
      });
    }
    const report = this.#waiting;
    if (!report || moment.seenStep < report.step) return;
    this.#waiting = undefined;
    this.floor.learn(report);
    this.#shares = findShares(report, this.figureCount);
    this.#tell();
  }

  #paint(
    position: number,
    before: Clocks & { readonly pawns: readonly Pawn[] },
    now: Clocks,
    pawn: Pawn,
  ): void {
    const last = before.pawns[position];
    const clock = position === this.own ? "step" : "seenStep";
    const [from, to] = [before[clock], now[clock]];
    if (!last || from <= 0 || to <= from || to - from > longestGap) return;
    if (from >= rules.lastStep) return;
    // A way belongs to the step at its end, as on the server.
    const step = Math.min(rules.lastStep, Math.ceil(to));
    leaveTrail(this.floor, position, last, pawn, step);
  }

  /** In the end, a close result needs more than whole numbers. */
  #round(share: number): number {
    const digits = this.#isOver ? 10 : 1;
    return Math.round(share * 100 * digits) / digits;
  }

  #tell(): void {
    const shares = this.#shares.map((share) => this.#round(share));
    if (this.#isOver) {
      this.#told = shares;
      return;
    }
    const told = shares.map((share, position) => {
      const last = this.#told[position] ?? 0;
      return Math.abs(share - last) >= worthTelling ? share : last;
    });
    const leader = shares.indexOf(Math.max(...shares));
    const best = shares[leader] ?? 0;
    this.#told = told.map((share, position) =>
      position === leader || share >= best ? (shares[position] ?? 0) : share,
    );
  }
}
