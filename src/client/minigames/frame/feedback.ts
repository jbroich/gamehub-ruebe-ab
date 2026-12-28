import type {
  Happening,
  MinigameRound,
  ScenePlace,
  Score,
} from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { Flights } from "./flights.ts";
import { findShoves } from "./shoves.ts";
import {
  findLeader,
  findScoreChanges,
  listScoreSides,
  readScores,
  type ScoreChange,
  type ScoreSide,
} from "./scores.ts";

/** After a longer break, nobody has to see everything that was missed. */
const longestBreakMs = 400;
/** What somebody brought explains the points that arrive this soon after it. */
const memoryMs = 500;
/** So long, everybody is told where to go in the beginning. */
const introductionMs = 6000;
/** Whoever has achieved nothing for this long may need help. */
const lostAfterMs = 9000;

/** The arrow would only be in the way of whoever is already there. */
const arrivedDistance = 1.3;
/**
 * The own figure is shown ahead of everything else, so the same blow may be found
 * twice: by looking at the figure, and a bit later by its game.
 */
const sameBlowMs = 300;
/** What it sounds like, on paper, if the own shove meets somebody. */
const ownHitWords = ["Rums!", "Zack!", "Weg da!"] as const;
/** Somebody was just shoved and does not fall for it again right away. */
const nudgeWord = "Steht!";

/** So long, a word can be read, in milliseconds. */
const wordMs = 950;

/** What a happening has to say, for as long as it is to be read. */
export interface Word {
  readonly id: number;
  readonly text: string;
  readonly kind: Happening["kind"];
  readonly isOwn: boolean;
  /** Whose head it appears above, unless it has a place of its own. */
  readonly position: number | undefined;
  readonly at: ScenePlace | undefined;
  readonly startedAt: number;
}

/** A change of a score, together with everything that is needed to show it. */
export interface ShownChange extends ScoreChange {
  /** Above whom it appears. */
  readonly position: number;
  readonly isOwn: boolean;
}

/**
 * Finds out what everybody has to notice: who gets points, what has just
 * happened, and whether somebody is lost. Is asked once per frame, before
 * anything is drawn, so that picture, sound and cards all tell the same.
 */
export class Feedback {
  /** Whose points are counted, in the order of their numbers. */
  readonly sides: readonly ScoreSide[];
  readonly flights = new Flights();
  readonly #round: MinigameRound;
  readonly #own: number;
  #scores: readonly (Score | undefined)[] = [];
  /** What the cards say. A number only arrives there once it has landed. */
  #shown: (Score | undefined)[] = [];
  /** How often something has landed, so that a card knows when to jump. */
  readonly #landings: number[] = [];
  #changes: readonly ShownChange[] = [];
  #happenings: readonly Happening[] = [];
  #ownHits: ReadonlySet<Happening> = new Set();
  #ownHitCount = 0;
  /** When a star appeared for somebody only because of how they moved. */
  readonly #foundHits = new Map<number, number>();
  /** When their game said that they were hit. */
  readonly #toldHits = new Map<number, number>();
  #words: readonly Word[] = [];
  #nextWordId = 0;
  #target: ScenePlace | undefined;
  #before: Moment | undefined;
  #updatedAt = -Infinity;
  #startedAt = Infinity;
  /** When the player has achieved something for the last time. */
  #succeededAt = -Infinity;
  /** Who has done something lately, for the points of a team. */
  readonly #doers = new Map<number, number>();

  constructor(options: {
    round: MinigameRound;
    own: number;
    figureCount: number;
  }) {
    this.#round = options.round;
    this.#own = options.own;
    this.sides = listScoreSides(options.round, options.figureCount);
  }

  /** What has happened in this frame, and only in this one. */
  get happenings(): readonly Happening[] {
    return this.#happenings;
  }

  /** Those that happened to somebody else because of the own figure. */
  get ownHits(): ReadonlySet<Happening> {
    return this.#ownHits;
  }

  /** What they have to say, for longer than a frame. */
  get words(): readonly Word[] {
    return this.#words;
  }

  /** When this frame is, in milliseconds. */
  get now(): number {
    return this.#updatedAt;
  }

  /** Which scores have changed in this frame. */
  get changes(): readonly ShownChange[] {
    return this.#changes;
  }

  /** Where the player should go, if somebody has to tell them. */
  get target(): ScenePlace | undefined {
    return this.#target;
  }

  /** Whether the game counts anything at all. */
  get hasScores(): boolean {
    return this.#round.readScore !== undefined;
  }

  /** Whether any card shows more than nothing. */
  get isUnscored(): boolean {
    return this.#shown.every((score) => !score?.value);
  }

  /** The score as its card shows it. */
  shownScoreOf(side: number): Score | undefined {
    return this.#shown[side];
  }

  landingsOf(side: number): number {
    return this.#landings[side] ?? 0;
  }

  /** The side that is ahead, by what the cards show. */
  get leader(): number | undefined {
    return findLeader(this.#shown);
  }

  /** Has to be called for every frame, before anybody asks for anything. */
  update(moment: Moment, now: number): void {
    const hasMissed = now - this.#updatedAt > longestBreakMs;
    const before = hasMissed ? undefined : this.#before;
    this.#before = moment;
    this.#updatedAt = now;
    const isPlaying = moment.phase === "PLAYING" || moment.phase === "RANKING";
    if (moment.phase === "PLAYING" && this.#startedAt === Infinity) {
      this.#startedAt = this.#succeededAt = now;
    }
    this.#happenings =
      before && isPlaying ? this.#findHappenings(moment, before, now) : [];
    this.#rememberDoers(now);
    this.#updateWords(
      now,
      before && isPlaying ? this.#findNudged(moment, before) : [],
    );
    this.#updateScores(moment, now, before !== undefined && isPlaying);
    this.#target = this.#findTarget(moment, now);
  }

  #findHappenings(moment: Moment, before: Moment, now: number): Happening[] {
    const isRecent = (time = -Infinity) => now - time < sameBlowMs;
    const all = this.#round.findHappenings?.(moment, before) ?? [];
    const told = all
      .filter(({ kind, position, text }) => {
        if (kind !== "HIT" || position === undefined) return true;
        this.#toldHits.set(position, now);
        return text !== undefined || !isRecent(this.#foundHits.get(position));
      })
      .map((one) => findBlame(one, moment));
    const ownHits = new Set<Happening>();
    const hits = findShoves(moment, before)
      .filter(({ position }) => !isRecent(this.#toldHits.get(position)))
      .map(({ position, by }): Happening => {
        this.#foundHits.set(position, now);
        if (by !== this.#own) return { kind: "HIT", position, by };
        const text = ownHitWords[this.#ownHitCount++ % ownHitWords.length];
        const hit = { kind: "HIT", position, by, text } as const;
        ownHits.add(hit);
        return hit;
      });
    this.#ownHits = ownHits;
    return [...told, ...hits];
  }

  #rememberDoers(now: number): void {
    for (const { kind, position } of this.#happenings) {
      if (position === undefined || kind === "WARN") continue;
      this.#doers.set(position, now);
      const isSuccess = kind === "TAKE" || kind === "BRING";
      if (position === this.#own && isSuccess) this.#succeededAt = now;
    }
  }

  /**
   * Whoever stands firm does not fly away, so it is no hit. But the player has to
   * know that the key did work.
   */
  #findNudged({ pawns }: Moment, before: Moment): Happening[] {
    return pawns.flatMap(({ nudgedBy }, position) => {
      const isNew = before.pawns[position]?.nudgedBy === undefined;
      const isOwn = nudgedBy !== undefined && nudgedBy === this.#own;
      return isNew && isOwn
        ? [{ kind: "WARN", position, text: nudgeWord }]
        : [];
    });
  }

  #updateWords(now: number, nudged: readonly Happening[]): void {
    const all = [...this.#happenings, ...nudged];
    const fresh = all.flatMap(({ text, kind, position, at }) => {
      if (!text) return [];
      const isOwn = position !== undefined && position === this.#own;
      const id = this.#nextWordId++;
      return [{ id, text, kind, isOwn, position, at, startedAt: now }];
    });
    const isVisible = ({ startedAt }: Word) => now - startedAt < wordMs;
    if (fresh.length === 0 && this.#words.every(isVisible)) return;
    // Nobody can read two things above the same head.
    const isReplaced = ({ position }: Word) =>
      position !== undefined && fresh.some((one) => one.position === position);
    const old = this.#words.filter((word) => !isReplaced(word));
    this.#words = [...old, ...fresh].filter(isVisible);
  }

  #updateScores(moment: Moment, now: number, isAnnounced: boolean): void {
    if (!this.hasScores) return;
    const scores = readScores(this.#round, this.sides, moment);
    const changes = isAnnounced ? findScoreChanges(this.#scores, scores) : [];
    this.#scores = scores;
    this.#changes = changes.map((change) => {
      const { positions } = this.sides[change.side] ?? { positions: [] };
      const isOwn = positions.includes(this.#own);
      if (isOwn && change.isGain) this.#succeededAt = now;
      return { ...change, isOwn, position: this.#findDoer(positions, now) };
    });
    for (const change of this.#changes) this.flights.add(change, change, now);
    for (const { side } of this.flights.advance(now)) {
      this.#landings[side] = this.landingsOf(side) + 1;
    }
    this.#shown = scores.map((score, side) =>
      this.flights.isAwaited(side) ? this.#shown[side] : score,
    );
  }

  /** Points of a team appear above whoever has just done something for them. */
  #findDoer(positions: readonly number[], now: number): number {
    const timeOf = (position: number) => this.#doers.get(position) ?? -Infinity;
    const recent = positions
      .filter((position) => now - timeOf(position) < memoryMs)
      .toSorted((one, other) => timeOf(other) - timeOf(one));
    const own = positions.find((position) => position === this.#own);
    return recent[0] ?? own ?? positions[0] ?? 0;
  }

  #findTarget(moment: Moment, now: number): ScenePlace | undefined {
    const pawn = moment.pawns[this.#own];
    if (!pawn || moment.phase !== "PLAYING") return undefined;
    const isNew = now - this.#startedAt < introductionMs;
    const isLost = now - this.#succeededAt > lostAfterMs;
    if (!isNew && !isLost) return undefined;
    const target = this.#round.findTarget?.(this.#own, moment);
    if (!target) return undefined;
    const distance = Math.hypot(target[0] - pawn.x, target[2] - pawn.z);
    return distance > arrivedDistance ? target : undefined;
  }
}

/** If a game only says that somebody was hit, their pawn may know by whom. */
function findBlame(happening: Happening, { pawns }: Moment): Happening {
  const { kind, position = -1, by, at } = happening;
  const shovedBy = pawns[position]?.shovedBy;
  const isUnknown = kind === "HIT" && by === undefined && at === undefined;
  return isUnknown && shovedBy !== undefined
    ? { ...happening, by: shovedBy }
    : happening;
}

/** How a word looks that appeared `age` milliseconds ago. */
export function poseWord(age: number): {
  rise: number;
  scale: number;
  opacity: number;
} {
  const share = Math.min(1, Math.max(0, age / wordMs));
  const pop = Math.min(1, share * 8);
  return {
    rise: 0.9 * Math.sqrt(share),
    scale: pop + 0.4 * Math.sin(Math.PI * pop),
    opacity: Math.min(1, (1 - share) * 4),
  };
}
