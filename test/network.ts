import type { KeyInput } from "../src/client/keyboard.ts";
import { RoomMirror } from "../src/client/mirror.ts";
import type { GuessInput } from "../src/client/prediction.ts";
import { Room, type Controls } from "../src/server/room.ts";
import { parseClientMessage, type Snapshot } from "../src/shared/messages.ts";
import {
  createPawn,
  idle,
  movePawns,
  type Arena,
  type Input,
  type MovePawns,
  type Pawn,
} from "../src/shared/movement.ts";

export interface Conditions {
  delayMs: number;
  /** Every message takes up to this much more or less time. */
  jitterMs: number;
  /** The share of messages that got lost on the way and were sent again. */
  slowShare: number;
  slowMs: number;
}

export const badConnection: Conditions = {
  delayMs: 100,
  jitterMs: 50,
  slowShare: 0.02,
  slowMs: 200,
};

/** Returns the same numbers for the same seed. */
export function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** Everybody changes their mind two times per second, on average. */
export function createWanderers(
  seed: number,
  { shoveShare = 0, jumpShare = 0.1 } = {},
): (player: number, now: number) => Input {
  const random = createRandom(seed);
  const minds = new Map<number, { until: number; input: Input }>();
  const pickDirection = () => Math.floor(random() * 3) - 1;
  return (player, now) => {
    const mind = minds.get(player);
    if (mind && now < mind.until) return mind.input;
    const input = {
      x: pickDirection(),
      z: pickDirection(),
      jump: random() < jumpShare,
      shove: random() < shoveShare,
    };
    minds.set(player, { until: now + 200 + random() * 600, input });
    return input;
  };
}

/** One direction of a WebSocket. It loses nothing and keeps the order. */
class Wire {
  readonly #deliver: (text: string) => void;
  readonly #conditions: Conditions;
  readonly #random: () => number;
  readonly #underway: { text: string; arrivesAt: number }[] = [];

  constructor(
    conditions: Conditions,
    random: () => number,
    deliver: (text: string) => void,
  ) {
    this.#conditions = conditions;
    this.#random = random;
    this.#deliver = deliver;
  }

  send(message: object, now: number): void {
    const { delayMs, jitterMs, slowShare, slowMs } = this.#conditions;
    const isSlow = this.#random() < slowShare;
    const delay =
      delayMs + jitterMs * (2 * this.#random() - 1) + (isSlow ? slowMs : 0);
    // What was sent later has to wait for what is still missing.
    const previous = this.#underway.at(-1)?.arrivesAt ?? 0;
    this.#underway.push({
      text: JSON.stringify(message),
      arrivesAt: Math.max(previous, now + delay),
    });
  }

  advance(now: number): void {
    while (this.#underway[0] && this.#underway[0].arrivesAt <= now) {
      const { text } = this.#underway[0];
      this.#underway.shift();
      this.#deliver(text);
    }
  }
}

interface Page {
  mirror: RoomMirror;
  controls: Controls;
  toServer: Wire;
  toPage: Wire;
  nextFrameAt: number;
}

export interface WorldOptions {
  /** One player for each of them. */
  starts: readonly ({ x: number; z: number } | Pawn)[];
  /** A plane, or the rules of a game, separately for the server and each page. */
  arena: Arena | { server: MovePawns; page: (player: number) => MovePawns };
  /** The same for everybody, or one for each player. */
  conditions: Conditions | readonly Conditions[];
  /** See `MinigameRound`. */
  guessInput?: GuessInput;
  seed?: number;
  /** How fast the clocks of the pages run compared to the server. */
  clockSpeeds?: number[];
  readInput?: (player: number, now: number) => KeyInput;
}

const frameMs = 1000 / 60;
/** How often the server asks for the time, as in main.ts. */
const serverIntervalMs = 10;

/** A server and its pages. Time only passes when the test says so. */
export class World {
  readonly room: Room;
  readonly pages: Page[];
  /** What happened when is told in the time of the test. */
  readInput: (player: number, now: number) => KeyInput;
  onFrame: (player: number) => void = () => {};
  onCorrection: (player: number, meters: number) => void = () => {};
  now = 0;
  readonly #options: WorldOptions;
  readonly #random: () => number;

  constructor(options: WorldOptions) {
    this.#options = options;
    this.#random = createRandom(options.seed ?? 1);
    this.readInput = options.readInput ?? (() => idle);
    this.room = new Room({
      playerIds: options.starts.map((_, player) => String(player)),
      pawns: options.starts.map((start) =>
        "facingX" in start ? start : createPawn(start.x, start.z),
      ),
      move: this.#findMove(),
      now: 0,
    });
    this.pages = options.starts.map((_, player) => this.#openPage(player));
  }

  run(ms: number): void {
    for (const end = this.now + ms; this.now < end; this.now++) {
      if (this.now % serverIntervalMs === 0) this.#advanceServer();
      this.pages.forEach((page, player) => {
        page.toServer.advance(this.now);
        page.toPage.advance(this.now);
        if (this.now < page.nextFrameAt) return;
        page.nextFrameAt += frameMs;
        page.mirror.advance(this.#clockOf(player), () => {
          const { pressedAt, ...input } = this.readInput(player, this.now);
          if (pressedAt === undefined) return input;
          return { ...input, pressedAt: this.#clockOf(player, pressedAt) };
        });
        this.onFrame(player);
      });
    }
  }

  reload(player: number): void {
    this.pages[player]?.controls.close();
    this.pages[player] = this.#openPage(player);
  }

  /** As if the page was in the background, where browsers draw no frames. */
  pause(player: number, ms: number): void {
    const page = this.pages[player];
    if (page) page.nextFrameAt += ms;
  }

  shownBy(player: number) {
    return this.pages[player]?.mirror.show() ?? [];
  }

  #advanceServer(): void {
    this.room.advance(this.now);
    for (const { controls, toPage } of this.pages) {
      const snapshot = controls.takeSnapshot();
      if (snapshot) toPage.send(snapshot, this.now);
    }
  }

  #openPage(player: number): Page {
    const { conditions: all, guessInput } = this.#options;
    const conditions = "delayMs" in all ? all : all[player];
    if (!conditions) throw new Error(`Player ${player} has no connection`);
    const controls = this.room.open(String(player));
    const mirror = new RoomMirror({
      own: player,
      move: this.#findMove(player),
      guessInput,
      send: (message) => toServer.send(message, this.now),
    });
    const toServer = new Wire(conditions, this.#random, (text) => {
      const message = parseClientMessage(text);
      if (message?.type !== "INPUT") throw new Error(`Refused: ${text}`);
      controls.receive(message);
    });
    const toPage = new Wire(conditions, this.#random, (text) => {
      const snapshot = JSON.parse(text) as Snapshot;
      const meters = mirror.receive(snapshot, this.#clockOf(player));
      this.onCorrection(player, meters);
    });
    const nextFrameAt = this.now + this.#random() * frameMs;
    return { mirror, controls, toServer, toPage, nextFrameAt };
  }

  /** Without a player for the server. */
  #findMove(player?: number): MovePawns {
    const { arena } = this.#options;
    if (!("server" in arena)) {
      return (pawns, inputs) => movePawns(pawns, inputs, arena);
    }
    return player === undefined ? arena.server : arena.page(player);
  }

  /** No device shows the same time as the server. */
  #clockOf(player: number, time = this.now): number {
    const speed = this.#options.clockSpeeds?.[player] ?? 1;
    return 5000 * (player + 1) + time * speed;
  }
}
