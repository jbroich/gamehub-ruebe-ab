import type { Contest, Contestant } from "../../server/contest.ts";
import { MinigameContest } from "../../server/minigames/frame.ts";
import type { Minigame } from "../../server/minigames/minigame.ts";
import { createContestStarter } from "../../server/minigames/starter.ts";
import type { Controls } from "../../server/room.ts";
import type { ContestView } from "../../shared/contest.ts";
import type { ClientMessage, Snapshot } from "../../shared/messages.ts";
import { createRandom, drawInteger, type Random } from "../../shared/random.ts";

const you = "you";
/** More often than pawns take steps, like on the server. */
const tickMs = 10;

export interface PracticeView {
  readonly view: ContestView;
  readonly receivedAt: number;
}

export interface PracticeOptions {
  readonly game: Minigame;
  /** Everybody who takes part. All but `own` are bots. */
  readonly figures: readonly number[];
  /** The figure of the player */
  readonly own: number;
  /**
   * Whether `figures` are already in the order of the pawns. Then the player has
   * the same place, team and job in every round, otherwise another one.
   */
  readonly isOrderFixed?: boolean;
  /** Which rounds begin with the explanation. The others begin at once. */
  readonly explains: "EVERY" | "FIRST" | "NONE";
  /**
   * Whether every round ends with the ranking and the payout, like a real one.
   * Otherwise, the next one follows as soon as everybody saw who won.
   */
  readonly hasFinale?: boolean;
  readonly show: (shown: PracticeView) => void;
  /** A whole round went by, and the player did not touch a key. */
  readonly onAbandoned?: () => void;
}

/**
 * Runs one round of a minigame after the other inside of the page, against bots.
 * Takes the place of the connection. Knows nothing about a real game that waits
 * meanwhile, and draws its own random numbers, so it cannot give anything away.
 */
export class PracticeServer {
  readonly #options: PracticeOptions;
  readonly #start;
  readonly #random: Random = createRandom(Math.floor(Math.random() * 2 ** 32));
  readonly #ticks: ReturnType<typeof setInterval>;
  #contest: Contest;
  #place: Controls | undefined;
  #showSnapshot: ((snapshot: Snapshot) => void) | undefined;
  #shown = "";
  #hasPressedKey = false;

  constructor(options: PracticeOptions) {
    this.#options = options;
    this.#start = createContestStarter({ games: [options.game] });
    this.#contest = this.#open(options.explains !== "NONE");
    this.#ticks = setInterval(() => this.#advance(), tickMs);
  }

  stop(): void {
    clearInterval(this.#ticks);
  }

  send(message: ClientMessage): void {
    const { own } = this.#options;
    if (message.type === "READY") this.#contest.setReady?.(own);
    if (message.type !== "INPUT") return;
    const { x, z, jump, shove } = message;
    if (x || z || jump || shove) this.#hasPressedKey = true;
    this.#place?.receive(message);
  }

  onSnapshot(showSnapshot: (snapshot: Snapshot) => void): () => void {
    this.#showSnapshot = showSnapshot;
    return () => {
      if (this.#showSnapshot === showSnapshot) this.#showSnapshot = undefined;
    };
  }

  #open(isExplained: boolean): Contest {
    const { game, own, isOrderFixed } = this.#options;
    const random = this.#random;
    const now = performance.now();
    this.#place = undefined;
    this.#hasPressedKey = false;
    const figures = isOrderFixed ? this.#options.figures : this.#shuffle();
    const contestants = figures.map((figure): Contestant => ({
      figure,
      playerId: figure === own ? you : undefined,
    }));
    const kind = game.kind === "DUEL" ? "DUEL" : "MINIGAME";
    const contest = isOrderFixed
      ? new MinigameContest({
          game,
          contestants,
          strengthOf: () => "AVERAGE",
          isKnown: true,
          random,
          now,
        })
      : this.#start({ request: { kind, figures }, contestants, random, now });
    if (!isExplained) contest.setReady?.(own);
    contest.advance(now);
    return contest;
  }

  /** Every round begins at another place, and maybe in another team. */
  #shuffle(): readonly number[] {
    const { figures } = this.#options;
    const first = drawInteger(this.#random, 0, figures.length - 1);
    return [...figures.slice(first), ...figures.slice(0, first)];
  }

  #advance(): void {
    const { own, explains, hasFinale, onAbandoned } = this.#options;
    this.#contest.advance(performance.now());
    if (this.#contest.view.phase === "RANKING" && !hasFinale) {
      // Nobody has to read a ranking that does not count.
      this.#contest.setReady?.(own);
    }
    if (this.#contest.ranking) {
      if (!this.#hasPressedKey) onAbandoned?.();
      this.#contest = this.#open(explains === "EVERY");
    }
    const { room, view } = this.#contest;
    const privateDetails = this.#contest.privateDetailsFor?.(own);
    const { phase, unready, details } = view;
    const content = JSON.stringify([phase, unready, details, privateDetails]);
    if (content !== this.#shown) {
      this.#shown = content;
      this.#options.show({
        // A copy, as if it came over the network.
        view: structuredClone({ ...view, privateDetails }),
        receivedAt: performance.now(),
      });
    }
    if (!room) return;
    this.#place ??= room.open(you);
    const snapshot = this.#place.takeSnapshot();
    if (snapshot) this.#showSnapshot?.(snapshot);
  }
}
