import { type BoardView, type ShowView, watchMs } from "../../shared/board.ts";
import { readStage, type StageMoment } from "./stage-moment.ts";

type Board = Pick<BoardView, "figures" | "turfs" | "awards" | "show">;

/** How long the stage takes to make room for the final page. */
const movingMs = 900;

/**
 * The clock of the show. The server only says when a step begins, and the page
 * counts on its own from there. Pictures, labels and sounds all ask here.
 */
export class ShowReader {
  readonly #readClock: () => number;
  #board: Board;
  #show: ShowView;
  /** On the clock of the page. */
  #startedAt: number;
  /** How much of the picture the final page covers, and since when. */
  #cover: { share: number; since: number } | undefined;
  /** Nothing ever goes back in time within a step. */
  #shownMs = 0;
  isCalm = false;

  /** @param readClock In milliseconds, the one `receivedAt` comes from. */
  constructor(
    board: Board,
    receivedAt: number,
    readClock: () => number = () => performance.now(),
  ) {
    this.#readClock = readClock;
    this.#board = board;
    this.#show = board.show ?? findLastPicture(board);
    this.#startedAt = receivedAt - this.#show.elapsedMs;
  }

  /** Has to be called with every view. */
  follow(board: Board, receivedAt: number): void {
    const { step } = this.#show;
    const show = board.show ?? findLastPicture(board);
    const isSame = JSON.stringify(step) === JSON.stringify(show.step);
    this.#board = board;
    // The winner goes on celebrating behind the final page.
    if (isSame && !board.show) return;
    // The same step stays the same object, so that everybody notices a new one.
    this.#show = isSame ? { ...show, step } : show;
    this.#startedAt = receivedAt - show.elapsedMs;
    if (!isSame) this.#shownMs = 0;
  }

  /** Leaves this share of the picture, on the left, to something else. */
  makeRoom(share: number): void {
    const since = this.#cover?.since ?? this.#readClock();
    this.#cover = { share, since };
  }

  read(): StageMoment {
    const elapsedMs = Math.max(0, this.#readClock() - this.#startedAt);
    this.#shownMs = Math.max(this.#shownMs, elapsedMs);
    return {
      ...readStage(this.#board, this.#show, this.#shownMs, this.isCalm),
      cover: this.#findCover(),
    };
  }

  #findCover(): number {
    if (!this.#cover) return 0;
    const { share, since } = this.#cover;
    const progress = (this.#readClock() - since) / movingMs;
    if (this.isCalm || progress >= 1) return share;
    return share * progress ** 2 * (3 - 2 * progress);
  }

  get lengthMs(): number {
    return this.#show.lengthMs;
  }
}

/** For whoever opens the page once everything is over. */
function findLastPicture({ figures }: Board): ShowView {
  const placements = figures.map(({ placement = 1 }) => placement);
  const places = [...new Set(placements)]
    .toSorted((one, other) => one - other)
    .map((placement) => ({
      placement,
      figures: [...placements.keys()].filter(
        (figure) => placements[figure] === placement,
      ),
    }));
  const lengthMs = watchMs.WINNER_REVEALED;
  return {
    step: { type: "WINNER_REVEALED", figures: places[0]?.figures ?? [] },
    elapsedMs: lengthMs,
    lengthMs,
    revealed: places.toReversed(),
    unready: [],
  };
}
