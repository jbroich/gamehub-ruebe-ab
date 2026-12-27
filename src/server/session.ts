import type { BoardEvent, Choice, DecisionKind } from "../shared/board.ts";
import { gang } from "../shared/gang.ts";
import type {
  PhaseView,
  PlayerView,
  RankedPlayer,
  RoundCount,
  View,
} from "../shared/messages.ts";
import { drawFrom, type Random } from "../shared/random.ts";
import type { StartContest } from "./contest.ts";
import type { Participant, Result } from "./hub.ts";
import { Match, type Standing } from "./match.ts";
import type { Room } from "./room.ts";

export const fewestPlayers = 2;
/** Reloading the page must not look like leaving. */
const graceMs = 5000;
const hostMissingMs = 60_000;
const aloneMs = 120_000;
const emptyMs = 60_000;
const defaultRounds: RoundCount = 8;
/**
 * More than all the cash a game can ever hold: 4 × 10 at the beginning and at
 * most 20 + 4 × 3 in each of 12 rounds. So whoever has the higher score has the
 * better placement, because there, cash only counts between equal turfs.
 */
const turfScore = 1000;

interface Player extends Participant {
  joined: boolean;
  connections: number;
  /** When the last connection was lost, or the session began. */
  goneSince: number;
  /** Missing until the player picks one, or the game starts. */
  figure: number | undefined;
}

type FinalRanking = Omit<RankedPlayer, "you">[];

type Phase =
  | { name: "WAITING" }
  | { name: "PLAYING"; match: Match }
  | { name: "FINISHED"; match: Match; ranking: FinalRanking }
  | { name: "ABORTED"; reason: string };

/** From the waiting room to the result, without knowing any network. */
export class Session {
  readonly #players: readonly Player[];
  readonly #now: () => number;
  readonly #random: Random;
  readonly #startContest: StartContest;
  readonly #pace: number;
  readonly #onResult: (result: Result) => void;
  #phase: Phase = { name: "WAITING" };
  #rounds: RoundCount = defaultRounds;
  /** Since when fewer players are here than a game needs. */
  #tooFewSince: number;
  #emptySince: number;

  constructor(options: {
    participants: Participant[];
    now: () => number;
    random: Random;
    startContest: StartContest;
    /** See `Match`. */
    pace?: number;
    onResult: (result: Result) => void;
  }) {
    this.#now = options.now;
    this.#random = options.random;
    this.#startContest = options.startContest;
    this.#pace = options.pace ?? 1;
    this.#onResult = options.onResult;
    const startedAt = this.#now();
    this.#tooFewSince = startedAt;
    this.#emptySince = startedAt;
    this.#players = options.participants.map((participant) => ({
      ...participant,
      joined: false,
      connections: 0,
      goneSince: startedAt,
      figure: undefined,
    }));
  }

  /** Where the pawns are, as long as a minigame has some. */
  get room(): Room | undefined {
    return this.#phase.name === "PLAYING" ? this.#phase.match.room : undefined;
  }

  /** Whether the player has a pawn in the room. The others only watch. */
  isInRoom(playerId: string): boolean {
    if (this.#phase.name !== "PLAYING") return false;
    return this.#phase.match.isContestant(figureOf(this.#find(playerId)));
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

  /** Returns whether the figure was still free. */
  pickFigure(playerId: string, figure: number): boolean {
    if (this.#phase.name !== "WAITING") return false;
    if (!this.#listFreeFigures().includes(figure)) return false;
    this.#find(playerId).figure = figure;
    return true;
  }

  /** Returns whether the player was allowed to decide about the rounds. */
  setRounds(playerId: string, rounds: RoundCount): boolean {
    if (this.#phase.name !== "WAITING") return false;
    if (!this.#isInCharge(this.#find(playerId))) return false;
    this.#rounds = rounds;
    return true;
  }

  /** Returns whether the player was allowed to start. */
  start(playerId: string): boolean {
    if (this.#phase.name !== "WAITING") return false;
    if (!this.#canStart(this.#find(playerId))) return false;
    // Also those who never joined get a figure, because they still may.
    for (const player of this.#players) {
      player.figure ??= drawFrom(this.#random, this.#listFreeFigures());
    }
    const match = new Match({
      playerIds: gang.map((_, figure) => this.#ownerOf(figure)?.playerId),
      rounds: this.#rounds,
      random: this.#random,
      startContest: this.#startContest,
      pace: this.#pace,
      now: this.#now(),
    });
    this.#phase = { name: "PLAYING", match };
    this.advance();
    return true;
  }

  /** Returns whether the choice was accepted. Otherwise, nothing changes. */
  decide(playerId: string, kind: DecisionKind, choice: Choice): boolean {
    // The time may be up without anyone having noticed yet.
    this.advance();
    if (this.#phase.name !== "PLAYING") return false;
    const figure = figureOf(this.#find(playerId));
    return this.#phase.match.decide(figure, kind, choice);
  }

  /** Lets time pass. Has to be called regularly. */
  advance(): void {
    const now = this.#now();
    const presentCount = this.#players.filter((p) => this.#isPresent(p)).length;
    if (presentCount > 0) this.#emptySince = now;
    if (presentCount === 0 || presentCount >= fewestPlayers) {
      this.#tooFewSince = now;
    }
    if (this.#phase.name === "PLAYING") this.#play(this.#phase.match, now);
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

  /** What happened since the last call. Contains nothing secret. */
  takeEvents(): BoardEvent[] {
    return "match" in this.#phase ? this.#phase.match.takeEvents() : [];
  }

  viewFor(playerId: string): View {
    const viewer = this.#find(playerId);
    return {
      players: [
        ...this.#players.map((player) => ({
          name: player.displayName,
          bot: false,
          host: player.host,
          you: player === viewer,
          joined: player.joined,
          present: this.#isPresent(player),
          ...(player.figure !== undefined && { figure: player.figure }),
        })),
        ...this.#describeBots(),
      ],
      phase: this.#phaseFor(viewer),
    };
  }

  #describeBots(): PlayerView[] {
    const bot = {
      bot: true,
      host: false,
      you: false,
      joined: true,
      present: true,
    };
    if (this.#phase.name === "WAITING") {
      // They take what is left, and that is still open.
      const count = gang.length - this.#players.length;
      return Array.from({ length: count }, () => ({ ...bot, name: "Bot" }));
    }
    return this.#listFreeFigures().map((figure) => ({
      ...bot,
      name: this.#nameOf(figure),
      figure,
    }));
  }

  #phaseFor(viewer: Player): PhaseView {
    const phase = this.#phase;
    switch (phase.name) {
      case "WAITING":
        return {
          name: "WAITING",
          rounds: this.#rounds,
          canStart: this.#canStart(viewer),
          inCharge: this.#isInCharge(viewer),
        };
      case "PLAYING":
        return { name: "PLAYING", ...phase.match.viewFor(figureOf(viewer)) };
      case "FINISHED":
        return {
          name: "FINISHED",
          ranking: phase.ranking.map((ranked) => ({
            ...ranked,
            you: ranked.figure === viewer.figure,
          })),
          board: phase.match.viewFor(figureOf(viewer)).board,
        };
      case "ABORTED":
        return phase;
    }
  }

  #play(match: Match, now: number): void {
    for (const player of this.#players) {
      match.setAway(figureOf(player), !this.#isPresent(player));
    }
    match.advance(now);
    if (match.standings) this.#finish(match, match.standings);
  }

  #finish(match: Match, standings: readonly Standing[]): void {
    const ranking = this.#rank(standings);
    this.#phase = { name: "FINISHED", match, ranking };
    this.#onResult({
      outcome: "COMPLETED",
      players: this.#players.map((player) => {
        const own = ranking.find(({ figure }) => figure === player.figure);
        if (!own) throw new Error(`${player.playerId} was not ranked`);
        const { placement = 1, turfCount, cash, joined, finished } = own;
        // The turfs of someone who never came were all won by a bot.
        const score = joined ? turfCount * turfScore + cash : 0;
        return { playerId: player.playerId, placement, score, finished };
      }),
    });
  }

  /**
   * Best first. Bots stand where they ended up, but without taking a placement
   * from anyone. Whoever never came shares the last one.
   */
  #rank(standings: readonly Standing[]): FinalRanking {
    const figures = standings.map((standing, figure) => {
      const player = this.#ownerOf(figure);
      return { ...standing, figure, player, joined: player?.joined ?? true };
    });
    const people = figures.filter(({ player }) => player?.joined);
    return figures
      .sort(
        (a, b) =>
          Number(b.joined) - Number(a.joined) || a.placement - b.placement,
      )
      .map(({ figure, player, joined, placement, turfCount, cash }) => {
        const better = people.filter(
          (other) => !joined || other.placement < placement,
        );
        return {
          name: this.#nameOf(figure),
          bot: !player,
          figure,
          turfCount,
          cash,
          joined,
          finished: !player || this.#isPresent(player),
          ...(player && { placement: 1 + better.length }),
        };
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

  /** The figures no person has. */
  #listFreeFigures(): number[] {
    return [...gang.keys()].filter((figure) => !this.#ownerOf(figure));
  }

  #ownerOf(figure: number): Player | undefined {
    return this.#players.find((player) => player.figure === figure);
  }

  #nameOf(figure: number): string {
    return this.#ownerOf(figure)?.displayName ?? gang[figure]?.name ?? "Bot";
  }

  #find(playerId: string): Player {
    const player = this.#players.find((p) => p.playerId === playerId);
    if (!player) throw new Error(`${playerId} does not take part`);
    return player;
  }
}

/** Only for a running game, because that gives everyone a figure. */
function figureOf({ playerId, figure }: Player): number {
  if (figure === undefined) throw new Error(`${playerId} has no figure`);
  return figure;
}
