import type {
  BoardEvent,
  Choice,
  DecisionKind,
  Tempo,
} from "../shared/board.ts";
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

/** With bots, that is enough for a whole game. */
export const fewestPlayers = 1;
/** Whoever has invited others does not start before one of them is there. */
const fewestOfSeveral = 2;
/** Even, so that teams are fair. Bots fill up to the next one. */
const figureCounts = [4, 6];
/** Reloading the page must not look like leaving. */
const graceMs = 5000;
const hostMissingMs = 60_000;
const aloneMs = 120_000;
const emptyMs = 60_000;
/** So long after the last player has left, nobody has to see the show, either. */
const desertedMs = 15_000;
const defaultRounds: RoundCount = 8;
/** Most people play it for the first time. */
const defaultTempo: Tempo = "EASY";
/**
 * More than all the cash a game can ever hold: 6 × 10 at the beginning and at
 * most 6 × (8 + 3 + 5) in each of 12 rounds, if everybody shares the first place
 * of every minigame and somebody always starts a stew.
 */
export const mostCash = 2000;
/**
 * Whoever has the higher score has the better placement: first counts how many
 * turfs somebody has together with up to two awards, then how many of them are
 * no awards, and then the cash.
 */
export const turfScore = 3 * mostCash;
export const awardScore = 2 * mostCash;

interface Player extends Participant {
  joined: boolean;
  connections: number;
  /** When the last connection was lost, or the session began. */
  goneSince: number;
  /** Missing until the player picks one, or the game starts. */
  character: number | undefined;
}

/** A figure of the running game, and who it is. */
interface Seat {
  readonly figure: number;
  readonly character: number;
  /** Missing if the figure belongs to a bot. */
  readonly player: Player | undefined;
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
  readonly #figureCount: number;
  readonly #fewestPlayers: number;
  /** By the number of the figure. Empty until the game starts. */
  #seats: readonly Seat[] = [];
  readonly #now: () => number;
  readonly #random: Random;
  readonly #startContest: StartContest;
  readonly #pace: number;
  readonly #onResult: (result: Result) => void;
  #phase: Phase = { name: "WAITING" };
  readonly #history: BoardEvent[] = [];
  #rounds: RoundCount = defaultRounds;
  #tempo: Tempo = defaultTempo;
  /**
   * Everybody who was there when the last round was over. Whoever leaves during
   * the show after it has played to the end.
   */
  #finishers: ReadonlySet<Player> | undefined;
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
    /** At least so many figures, even if fewer would do. */
    fewestFigures?: number;
    onResult: (result: Result) => void;
  }) {
    this.#now = options.now;
    this.#random = options.random;
    this.#startContest = options.startContest;
    this.#pace = options.pace ?? 1;
    this.#onResult = options.onResult;
    const { length } = options.participants;
    this.#fewestPlayers = Math.min(length, fewestOfSeveral);
    const least = Math.max(length, options.fewestFigures ?? 0);
    const figureCount = figureCounts.find((count) => count >= least);
    if (!figureCount) throw new RangeError(`${length} players are too many`);
    this.#figureCount = figureCount;
    const startedAt = this.#now();
    this.#tooFewSince = startedAt;
    this.#emptySince = startedAt;
    this.#players = options.participants.map((participant) => ({
      ...participant,
      joined: false,
      connections: 0,
      goneSince: startedAt,
      character: undefined,
    }));
  }

  /** Where the pawns are, as long as a minigame has some. */
  get room(): Room | undefined {
    return this.#phase.name === "PLAYING" ? this.#phase.match.room : undefined;
  }

  /** What the running minigame tells everybody besides its pawns. */
  get contestDetails(): unknown {
    if (this.#phase.name !== "PLAYING") return undefined;
    return this.#phase.match.contestDetails;
  }

  /** What it tells nobody but this player. */
  privateDetailsFor(playerId: string): unknown {
    if (this.#phase.name !== "PLAYING") return undefined;
    return this.#phase.match.privateDetailsFor(this.#figureOf(playerId));
  }

  /** Whether the player has a pawn in the room. The others only watch. */
  isInRoom(playerId: string): boolean {
    if (this.#phase.name !== "PLAYING") return false;
    return this.#phase.match.isContestant(this.#figureOf(playerId));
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

  /** Returns whether the character was still free. */
  pickCharacter(playerId: string, character: number): boolean {
    if (this.#phase.name !== "WAITING") return false;
    if (!this.#listFreeCharacters().includes(character)) return false;
    this.#find(playerId).character = character;
    return true;
  }

  /** Returns whether the player was allowed to decide about the rounds. */
  setRounds(playerId: string, rounds: RoundCount): boolean {
    if (this.#phase.name !== "WAITING") return false;
    if (!this.#isInCharge(this.#find(playerId))) return false;
    this.#rounds = rounds;
    return true;
  }

  /** Returns whether the player was allowed to decide about the tempo. */
  setTempo(playerId: string, tempo: Tempo): boolean {
    if (this.#phase.name !== "WAITING") return false;
    if (!this.#isInCharge(this.#find(playerId))) return false;
    this.#tempo = tempo;
    return true;
  }

  /** Returns whether the player was allowed to start. */
  start(playerId: string): boolean {
    if (this.#phase.name !== "WAITING") return false;
    if (!this.#canStart(this.#find(playerId))) return false;
    this.#seats = this.#assignSeats();
    const match = new Match({
      playerIds: this.#seats.map(({ player }) => player?.playerId),
      rounds: this.#rounds,
      random: this.#random,
      startContest: this.#startContest,
      pace: this.#pace,
      tempo: this.#tempo,
      hasIntro: true,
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
    return this.#phase.match.decide(this.#figureOf(playerId), kind, choice);
  }

  setReady(playerId: string): void {
    this.advance();
    if (this.#phase.name !== "PLAYING") return;
    this.#phase.match.setReady(this.#figureOf(playerId));
  }

  setPracticing(playerId: string, isPracticing: boolean): void {
    this.advance();
    if (this.#phase.name !== "PLAYING") return;
    this.#phase.match.setPracticing(this.#figureOf(playerId), isPracticing);
  }

  /** Lets time pass. Has to be called regularly. */
  advance(): void {
    const now = this.#now();
    const presentCount = this.#players.filter((p) => this.#isPresent(p)).length;
    if (presentCount > 0) this.#emptySince = now;
    if (presentCount === 0 || presentCount >= this.#fewestPlayers) {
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

  /** What happened since the last call. */
  takeEvents(): BoardEvent[] {
    const events = "match" in this.#phase ? this.#phase.match.takeEvents() : [];
    this.#history.push(...events);
    return events;
  }

  /** Everything that was ever taken, for pages that come late. */
  get history(): readonly BoardEvent[] {
    return this.#history;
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
          ...this.#describeFigure(player),
        })),
        ...this.#describeBots(),
      ],
      phase: this.#phaseFor(viewer),
    };
  }

  /** Whatever is already known about it. */
  #describeFigure(player: Player): Pick<PlayerView, "figure" | "character"> {
    const { character } = player;
    const seat = this.#seats.find((other) => other.player === player);
    return {
      ...(seat && { figure: seat.figure }),
      ...(character !== undefined && { character }),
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
    if (this.#seats.length === 0) {
      // They take what is left, and that is still open.
      const count = this.#figureCount - this.#players.length;
      return Array.from({ length: count }, () => ({ ...bot, name: "Bot" }));
    }
    return this.#seats
      .filter(({ player }) => !player)
      .map((seat) => ({
        ...bot,
        name: nameOf(seat),
        figure: seat.figure,
        character: seat.character,
      }));
  }

  #phaseFor(viewer: Player): PhaseView {
    const phase = this.#phase;
    switch (phase.name) {
      case "WAITING":
        return {
          name: "WAITING",
          rounds: this.#rounds,
          tempo: this.#tempo,
          canStart: this.#canStart(viewer),
          inCharge: this.#isInCharge(viewer),
        };
      case "PLAYING":
        return {
          name: "PLAYING",
          ...phase.match.viewFor(this.#figureOf(viewer.playerId)),
        };
      case "FINISHED": {
        const own = this.#figureOf(viewer.playerId);
        return {
          name: "FINISHED",
          ranking: phase.ranking.map((ranked) => ({
            ...ranked,
            you: ranked.figure === own,
          })),
          board: phase.match.viewFor(own).board,
        };
      }
      case "ABORTED":
        return phase;
    }
  }

  #play(match: Match, now: number): void {
    for (const { figure, player } of this.#seats) {
      if (player) match.setAway(figure, !this.#isPresent(player));
    }
    match.advance(now);
    if (match.isShowing) {
      this.#finishers ??= new Set(
        this.#players.filter((player) => this.#isPresent(player)),
      );
      // The result is certain, and must not get lost because of the show.
      if (now - this.#emptySince >= desertedMs) match.skipShow();
    }
    if (match.standings) this.#finish(match, match.standings);
  }

  #finish(match: Match, standings: readonly Standing[]): void {
    const ranking = this.#rank(standings);
    this.#phase = { name: "FINISHED", match, ranking };
    this.#onResult({
      outcome: "COMPLETED",
      players: this.#players.map(({ playerId }) => {
        const figure = this.#figureOf(playerId);
        const own = ranking.find((ranked) => ranked.figure === figure);
        if (!own) throw new Error(`${playerId} was not ranked`);
        const { placement = 1, joined, finished } = own;
        // The turfs of someone who never came were all won by a bot.
        const score = joined ? scoreOf(own) : 0;
        return { playerId, placement, score, finished };
      }),
    });
  }

  /**
   * Best first. Bots stand where they ended up, but without taking a placement
   * from anyone. Whoever never came shares the last one.
   */
  #rank(standings: readonly Standing[]): FinalRanking {
    const figures = this.#seats.map((seat) => {
      const standing = standings[seat.figure];
      if (!standing) throw new Error(`Figure ${seat.figure} has no standing`);
      return { ...standing, seat, joined: seat.player?.joined ?? true };
    });
    const people = figures.filter(({ seat }) => seat.player?.joined);
    return figures
      .sort(
        (a, b) =>
          Number(b.joined) - Number(a.joined) || a.placement - b.placement,
      )
      .map(({ seat, joined, placement, turfCount, awardCount, cash }) => {
        const { figure, character, player } = seat;
        const better = people.filter(
          (other) => !joined || other.placement < placement,
        );
        return {
          name: nameOf(seat),
          bot: !player,
          figure,
          character,
          turfCount,
          awardCount,
          cash,
          joined,
          finished:
            !player ||
            this.#isPresent(player) ||
            this.#finishers?.has(player) === true,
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
    return this.#isInCharge(player) && presentCount >= this.#fewestPlayers;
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

  #assignSeats(): Seat[] {
    const seats: Seat[] = this.#players.map((player, figure) => {
      // Also those who never joined get a character, because they still may.
      player.character ??= drawFrom(this.#random, this.#listFreeCharacters());
      return { figure, character: player.character, player };
    });
    let free = this.#listFreeCharacters();
    for (let figure = seats.length; figure < this.#figureCount; figure++) {
      const character = drawFrom(this.#random, free);
      free = free.filter((other) => other !== character);
      seats.push({ figure, character, player: undefined });
    }
    return seats;
  }

  /** The characters no person has. */
  #listFreeCharacters(): number[] {
    return [...gang.keys()].filter(
      (character) =>
        !this.#players.some((player) => player.character === character),
    );
  }

  /** Only for a running game, because that gives everyone a figure. */
  #figureOf(playerId: string): number {
    const seat = this.#seats.find(
      ({ player }) => player?.playerId === playerId,
    );
    if (!seat) throw new Error(`${playerId} has no figure`);
    return seat.figure;
  }

  #find(playerId: string): Player {
    const player = this.#players.find((p) => p.playerId === playerId);
    if (!player) throw new Error(`${playerId} does not take part`);
    return player;
  }
}

function scoreOf({
  turfCount,
  awardCount,
  cash,
}: Pick<Standing, "turfCount" | "awardCount" | "cash">): number {
  const ownCount = turfCount - awardCount;
  return ownCount * turfScore + awardCount * awardScore + cash;
}

function nameOf({ player, character }: Seat): string {
  return player?.displayName ?? gang[character]?.name ?? "Bot";
}
