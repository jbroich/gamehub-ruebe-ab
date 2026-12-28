import type { Contest } from "../src/server/contest.ts";
import type { Minigame } from "../src/server/minigames/minigame.ts";
import { createContestStarter } from "../src/server/minigames/starter.ts";
import { Onlooker } from "../src/server/onlooker.ts";
import type { Controls } from "../src/server/room.ts";
import type { ContestView } from "../src/shared/contest.ts";
import type { ClientMessage, Snapshot } from "../src/shared/messages.ts";
import {
  createRandom,
  drawInteger,
  type Random,
} from "../src/shared/random.ts";

/** The figure of the player, everybody else is a bot. */
export const ownFigure = 0;
/** More often than pawns take steps, like on the server. */
const tickMs = 10;
/** Whoever skips the explanation still sees that something begins. */
const leastExplanationMs = 400;

export interface PracticeView {
  readonly view: ContestView;
  readonly receivedAt: number;
}

/** Runs one minigame after the other inside of the page, without the board. */
export class PracticeServer {
  readonly #start;
  readonly #random: Random = createRandom(Math.floor(Math.random() * 2 ** 32));
  readonly #figures: readonly number[];
  readonly #isDuel: boolean;
  readonly #show: (shown: PracticeView) => void;
  readonly #ticks: ReturnType<typeof setInterval>;
  #contest: Contest;
  #place: Controls | Onlooker | undefined;
  #showSnapshot: ((snapshot: Snapshot) => void) | undefined;
  #shown = "";
  /** The clock is ahead by whatever the player skipped. */
  #skippedMs = 0;

  constructor(
    game: Minigame,
    figureCount: number,
    show: (shown: PracticeView) => void,
  ) {
    this.#start = createContestStarter({ games: [game] });
    this.#figures = Array.from({ length: figureCount }, (_, index) => index);
    this.#isDuel = game.kind === "DUEL";
    this.#show = show;
    this.#contest = this.#open();
    this.#ticks = setInterval(() => this.#advance(), tickMs);
  }

  stop(): void {
    clearInterval(this.#ticks);
  }

  /** Whoever knows the game does not want to read about it again. */
  skipExplanation(): void {
    const { phase, remainingMs } = this.#contest.view;
    if (phase !== "EXPLAINING") return;
    this.#skippedMs += Math.max(0, remainingMs - leastExplanationMs);
    this.#shown = "";
  }

  send(message: ClientMessage): void {
    if (message.type === "INPUT") this.#place?.receive(message);
  }

  onSnapshot(showSnapshot: (snapshot: Snapshot) => void): () => void {
    this.#showSnapshot = showSnapshot;
    return () => {
      if (this.#showSnapshot === showSnapshot) this.#showSnapshot = undefined;
    };
  }

  get #now(): number {
    return performance.now() + this.#skippedMs;
  }

  #open(): Contest {
    this.#place = undefined;
    // Every round begins at another place, and maybe in another team.
    const first = drawInteger(this.#random, 0, this.#figures.length - 1);
    const figures = [
      ...this.#figures.slice(first),
      ...this.#figures.slice(0, first),
    ];
    return this.#start({
      request: { kind: this.#isDuel ? "DUEL" : "MINIGAME", figures },
      contestants: figures.map((figure) => ({
        figure,
        playerId: figure === ownFigure ? "you" : undefined,
      })),
      random: this.#random,
      now: this.#now,
    });
  }

  #advance(): void {
    this.#contest.advance(this.#now);
    if (this.#contest.ranking) this.#contest = this.#open();
    const { room, view } = this.#contest;
    const privateDetails = this.#contest.privateDetailsFor?.(ownFigure);
    const { phase, details } = view;
    const content = JSON.stringify([phase, details, privateDetails]);
    if (content !== this.#shown) {
      this.#shown = content;
      this.#show({
        // A copy, as if it came over the network.
        view: structuredClone({ ...view, privateDetails }),
        receivedAt: performance.now(),
      });
    }
    if (!room) return;
    this.#place ??= room.open("you");
    const snapshot = this.#place.takeSnapshot();
    if (snapshot) this.#showSnapshot?.(snapshot);
  }
}
