import type { PhaseView, RankedPlayer, View } from "../shared/messages.ts";
import {
  createPlaygroundPawns,
  moveOnPlayground,
} from "../shared/playground.ts";
import type { Participant, Result } from "./hub.ts";
import { Room } from "./room.ts";

export const fewestPlayers = 2;
/** Reloading the page must not look like leaving. */
const graceMs = 5000;
const hostMissingMs = 60_000;
const aloneMs = 120_000;
const emptyMs = 60_000;
/** Stands in for the board until it exists, see PLAN.md 1.6. */
const warmUpMs = 20_000;

interface Player extends Participant {
  joined: boolean;
  connections: number;
  /** When the last connection was lost, or the session began. */
  goneSince: number;
}

type Phase =
  | { name: "WAITING" }
  | { name: "PLAYING"; endsAt: number; room: Room }
  | { name: "FINISHED"; placements: Map<string, number>; finished: Set<string> }
  | { name: "ABORTED"; reason: string };

/** From the waiting room to the result, without knowing any network. */
export class Session {
  readonly #players: Player[];
  readonly #now: () => number;
  readonly #onResult: (result: Result) => void;
  #phase: Phase = { name: "WAITING" };
  /** Since when fewer players are here than a game needs. */
  #tooFewSince: number;
  #emptySince: number;

  constructor(options: {
    participants: Participant[];
    now: () => number;
    onResult: (result: Result) => void;
  }) {
    this.#now = options.now;
    this.#onResult = options.onResult;
    const startedAt = this.#now();
    this.#tooFewSince = startedAt;
    this.#emptySince = startedAt;
    this.#players = options.participants.map((participant) => ({
      ...participant,
      joined: false,
      connections: 0,
      goneSince: startedAt,
    }));
  }

  /** Where the pawns are, as long as there is something to play. */
  get room(): Room | undefined {
    return this.#phase.name === "PLAYING" ? this.#phase.room : undefined;
  }

  join(playerId: string): void {
    this.#find(playerId).joined = true;
  }

  connect(playerId: string): void {
    this.#find(playerId).connections++;
    this.advance();
  }

  disconnect(playerId: string): void {
    const player = this.#find(playerId);
    player.connections--;
    if (player.connections === 0) player.goneSince = this.#now();
  }

  /** Returns whether the player was allowed to start. */
  start(playerId: string): boolean {
    if (this.#phase.name !== "WAITING") return false;
    if (!this.#canStart(this.#find(playerId))) return false;
    const now = this.#now();
    const room = new Room({
      playerIds: this.#players.map((other) => other.playerId),
      pawns: createPlaygroundPawns(this.#players.length),
      move: moveOnPlayground,
      now,
    });
    this.#phase = { name: "PLAYING", endsAt: now + warmUpMs, room };
    return true;
  }

  /** Lets time pass. Has to be called regularly. */
  advance(): void {
    const now = this.#now();
    this.room?.advance(now);
    const presentCount = this.#players.filter((p) => this.#isPresent(p)).length;
    if (presentCount > 0) this.#emptySince = now;
    if (presentCount === 0 || presentCount >= fewestPlayers) {
      this.#tooFewSince = now;
    }
    if (this.#phase.name === "PLAYING" && now >= this.#phase.endsAt) {
      this.#finish();
    }
    if (this.#phase.name !== "WAITING" && this.#phase.name !== "PLAYING") {
      return;
    }
    if (now - this.#emptySince >= emptyMs) {
      this.#abort("Niemand war mehr da");
    } else if (
      this.#phase.name === "WAITING" &&
      now - this.#tooFewSince >= aloneMs
    ) {
      this.#abort("Es sind nicht genug Leute gekommen");
    }
  }

  /** The hub ended the session, so there is nobody left to tell the result. */
  shutDown(): void {
    if (this.#phase.name === "FINISHED") return;
    this.#phase = { name: "ABORTED", reason: "Das Spiel wurde beendet" };
  }

  viewFor(playerId: string): View {
    const viewer = this.#find(playerId);
    return {
      players: this.#players.map((player) => ({
        name: player.displayName,
        host: player.host,
        you: player === viewer,
        joined: player.joined,
        present: this.#isPresent(player),
      })),
      phase: this.#phaseFor(viewer),
    };
  }

  #phaseFor(viewer: Player): PhaseView {
    const phase = this.#phase;
    switch (phase.name) {
      case "WAITING":
        return {
          name: "WAITING",
          canStart: this.#canStart(viewer),
          inCharge: this.#isInCharge(viewer),
        };
      case "PLAYING":
        return {
          name: "PLAYING",
          remainingMs: Math.max(0, phase.endsAt - this.#now()),
        };
      case "FINISHED":
        return { name: "FINISHED", ranking: this.#rankingFor(viewer, phase) };
      case "ABORTED":
        return phase;
    }
  }

  #rankingFor(
    viewer: Player,
    phase: Extract<Phase, { name: "FINISHED" }>,
  ): RankedPlayer[] {
    return this.#players
      .map((player) => ({
        name: player.displayName,
        you: player === viewer,
        placement: phase.placements.get(player.playerId) ?? 1,
        finished: phase.finished.has(player.playerId),
      }))
      .sort((a, b) => a.placement - b.placement);
  }

  #finish(): void {
    const joined = this.#players.filter((player) => player.joined);
    const placements = new Map(
      this.#players.map((player) => [
        player.playerId,
        player.joined ? 1 : joined.length + 1,
      ]),
    );
    const finished = new Set(
      joined
        .filter((player) => this.#isPresent(player))
        .map((player) => player.playerId),
    );
    this.#phase = { name: "FINISHED", placements, finished };
    this.#onResult({
      outcome: "COMPLETED",
      players: this.#players.map(({ playerId }) => ({
        playerId,
        placement: placements.get(playerId) ?? 1,
        score: 0,
        finished: finished.has(playerId),
      })),
    });
  }

  #abort(reason: string): void {
    this.#phase = { name: "ABORTED", reason };
    this.#onResult({ outcome: "ABORTED", reason });
  }

  #canStart(player: Player): boolean {
    const presentCount = this.#players.filter((p) => this.#isPresent(p)).length;
    return this.#isInCharge(player) && presentCount >= fewestPlayers;
  }

  /** The host decides, but a missing host must not block the others. */
  #isInCharge(player: Player): boolean {
    if (player.host) return true;
    return this.#players.every(
      (other) =>
        !other.host ||
        (other.connections === 0 &&
          this.#now() - other.goneSince >= hostMissingMs),
    );
  }

  #isPresent(player: Player): boolean {
    if (!player.joined) return false;
    return player.connections > 0 || this.#now() - player.goneSince < graceMs;
  }

  #find(playerId: string): Player {
    const player = this.#players.find((p) => p.playerId === playerId);
    if (!player) throw new Error(`${playerId} does not take part`);
    return player;
  }
}
