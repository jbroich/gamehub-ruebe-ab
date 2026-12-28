import { hasFallen, type Pawn, shoveCoolDown } from "../../shared/movement.ts";
import { type CharacterName, characterNameOf } from "../characters.ts";
import type { Moment } from "../minigames/moment.ts";
import type { SoundDesign } from "./design.ts";
import * as frame from "./effects/frame.ts";
import * as moves from "./effects/moves.ts";
import { steps } from "./effects/steps.ts";
import type { MusicRequest } from "./music/band.ts";
import { market } from "./music/market.ts";
import type { Piece } from "./music/piece.ts";
import { track, trackWaiting } from "./music/track.ts";
import { panOf, type Speaker } from "./speaker.ts";

/** What a minigame plays while it runs, and what before and after that. */
export interface MinigameMusic {
  readonly waiting: Piece;
  /** Starts together with the game, at its first bar. */
  readonly playing: Piece;
}

/** Belongs to all games in which everybody runs and dodges. */
export const trackMusic: MinigameMusic = {
  waiting: trackWaiting,
  playing: track,
};

/** What has changed since the last frame. */
export interface Change {
  readonly now: Moment;
  readonly before: Moment;
  /** The position of the own pawn, or -1 for whoever only watches. */
  readonly own: number;
}

/**
 * What a minigame sounds like. Counting down, the start signal, steps, jumps,
 * shoves, being out and the result come from the frame, for every game.
 */
export interface MinigameSounds {
  /** Everything `play` needs. Is recorded while the game is explained. */
  readonly designs: readonly SoundDesign[];
  /**
   * Is called for every frame, with the scene and with the flat picture. It gets
   * the same moment as both of them, so a sound fits what is to be seen.
   */
  play(speaker: Speaker, change: Change): void;
  /**
   * Which music belongs to it. Without it, the music of the map goes on quietly.
   * Choose `SILENCE` if the players have to listen to something.
   */
  readonly music?: MinigameMusic | "SILENCE";
  /**
   * False if nobody walks although the pawns move, for example on a boat. If
   * that is not the same for everybody, it says so by their positions.
   */
  readonly hasSteps?: boolean | ((position: number) => boolean);
  /**
   * Where a pawn is to be heard, from -1 to 1. Without it, the picture shows
   * about eight meters to both sides of the middle.
   */
  findPan?(pawn: Pawn, now: Moment, own: number): number;
}

/** The music of the map stays in the background of games that have none. */
const mapMusicVolume = 0.55;
/** While somebody reads, it is there, but not more. */
const waitingVolume = 0.8;
/** While somebody runs, steps and jumps have to stand out from it. */
const playingVolume = 0.8;

/** Which music a minigame needs before, while and after it is played. */
export function findMusic(
  { music }: Pick<MinigameSounds, "music"> = {},
  isPlaying: boolean,
): MusicRequest {
  const isInFront = true;
  if (music === "SILENCE") return { isInFront };
  if (!music) return { isInFront, piece: market, volume: mapMusicVolume };
  if (isPlaying) {
    return {
      isInFront,
      piece: music.playing,
      volume: playingVolume,
      fromBar: 0,
    };
  }
  return { isInFront, piece: music.waiting, volume: waitingVolume };
}

/**
 * Whether the game has just passed this step, or a moment of it with fractions.
 * Compare `step` for whatever belongs to the own figure and the world around it,
 * and `seenStep` for whatever somebody has to react to.
 */
export function hasPassed(at: number, before: number, now: number): boolean {
  return before < at && at <= now;
}

/** After a longer break, nobody has to hear everything that was missed. */
const longestBreakMs = 400;
/** Everybody else is quieter, so that the own figure stands out. */
const othersVolume = 0.55;
/** There is music as well, which the board has less of. */
const stepVolume = 1.4;
/** In meters from the middle. Further away, it does not get more to the side. */
const usualHalfWidth = 8;
/** Below that, in meters per second, a pawn only comes to rest. */
const slowestStep = 0.8;
/** Nobody can land twice within this time. A correction may look like it. */
const shortestJumpMs = 120;

/** How many steps everybody takes for one meter. Only the scene is precise. */
export const stepsPerMeter: Readonly<Record<CharacterName, number>> = {
  KNARZ: 0.9,
  ZUNDER: 0.76,
  BARON: 0.71,
  SPLITTER: 0.61,
  LOCKE: 1.13,
  KOLBEN: 0.69,
};

/** Heavy ones land heavily. */
const landingPitch: Readonly<Record<CharacterName, number>> = {
  KNARZ: 0.78,
  ZUNDER: 1.2,
  BARON: 0.95,
  SPLITTER: 1.3,
  LOCKE: 1.1,
  KOLBEN: 1,
};

const silentGame: MinigameSounds = { designs: [], play() {} };

/** Everything that is to be recorded before the game begins. */
export function designsOf(game: MinigameSounds = silentGame): SoundDesign[] {
  return [
    ...game.designs,
    ...Object.values(steps),
    ...Object.values(moves),
    ...Object.values(frame),
  ];
}

/**
 * Turns the moments of a minigame into sounds. Knows nothing but what the page
 * shows anyway, so listening tells nobody more than looking.
 */
export class MinigameListener {
  readonly #speaker: Speaker;
  readonly #game: MinigameSounds;
  readonly #own: number;
  readonly #cast: readonly CharacterName[];
  /** Whether the scene says when a foot comes down. */
  hasScene = false;
  #before: Moment | undefined;
  #heardAt = -Infinity;
  /** How much of the next step is done, by position. */
  readonly #strides: number[] = [];
  readonly #landedAt: number[] = [];

  constructor(options: {
    speaker: Speaker;
    game?: MinigameSounds;
    /** The position of the own pawn, or -1. */
    own: number;
    /** Who takes part, by the position in `gang`, in the order of the pawns. */
    characters: readonly number[];
  }) {
    this.#speaker = options.speaker;
    this.#game = options.game ?? silentGame;
    this.#own = options.own;
    this.#cast = options.characters.map(characterNameOf);
  }

  /** Has to be called for every frame. */
  hear(moment: Moment, now: number): void {
    const elapsedMs = now - this.#heardAt;
    const before = elapsedMs > longestBreakMs ? moment : this.#before;
    this.#before = moment;
    this.#heardAt = now;
    if (!before) return;
    this.#hearFrame(moment, before);
    for (const [position, pawn] of moment.pawns.entries()) {
      const last = before.pawns[position];
      // Whoever comes back does not jump or land, they are just there again.
      if (!last || hasFallen(pawn) || hasFallen(last)) continue;
      this.#hearPawn(position, pawn, last, now);
      if (!this.hasScene) this.#walk(position, pawn, elapsedMs);
    }
    this.#game.play(this.#speaker, { now: moment, before, own: this.#own });
  }

  /** The scene calls this whenever a foot comes down. */
  step(position: number): void {
    const pawn = this.#before?.pawns[position];
    const name = this.#cast[position];
    const { hasSteps = true } = this.#game;
    const isWalking =
      typeof hasSteps === "function" ? hasSteps(position) : hasSteps;
    if (!pawn || !name || !isWalking || hasFallen(pawn)) return;
    const { volume, pan } = this.#placeOf(position, pawn);
    this.#speaker.play(steps[name], {
      volume: volume * stepVolume,
      pan,
      // No foot comes down twice in the same way.
      pitch: 0.94 + 0.12 * Math.abs(Math.sin(pawn.x * 7 + pawn.z * 3)),
    });
  }

  #hearFrame(now: Moment, before: Moment): void {
    const speaker = this.#speaker;
    if (now.phase === "COUNTDOWN") {
      const left = Math.ceil(now.startsIn);
      const isNext =
        before.phase !== "COUNTDOWN" || left !== Math.ceil(before.startsIn);
      if (left > 0 && isNext) {
        speaker.play(frame.count, { pitch: 1.3 - 0.1 * Math.min(3, left) });
      }
    }
    if (now.phase === "PLAYING" && before.phase !== "PLAYING") {
      speaker.play(frame.start);
    }
    for (const [position, pawn] of now.pawns.entries()) {
      const last = before.pawns[position];
      if (!last || !hasFallen(pawn) || hasFallen(last)) continue;
      const isOwn = position === this.#own;
      speaker.play(isOwn ? frame.ownExit : frame.out, {
        pan: isOwn ? 0 : this.#findPan(last),
      });
    }
    if (now.phase === "RANKING" && before.phase !== "RANKING") {
      const { winners, pawns } = now;
      const isDraw = winners.length === pawns.length;
      const hasWon = winners.includes(this.#own);
      speaker.play(
        this.#own < 0 || isDraw
          ? frame.finish
          : hasWon
            ? frame.victory
            : frame.defeat,
      );
    }
  }

  #hearPawn(position: number, pawn: Pawn, last: Pawn, now: number): void {
    const name = this.#cast[position];
    if (!name) return;
    const speaker = this.#speaker;
    const place = this.#placeOf(position, pawn);
    const pitch = landingPitch[name];
    if (last.velocityY < 0 && pawn.velocityY >= 0) {
      const landedAt = this.#landedAt[position] ?? -Infinity;
      if (now - landedAt >= shortestJumpMs) {
        speaker.play(moves.landing, { ...place, pitch });
        this.#landedAt[position] = now;
      }
    }
    if (last.velocityY <= 0 && pawn.velocityY > 0) {
      speaker.play(moves.jump, { ...place, pitch });
    }
    const hasShoved =
      pawn.shoveCoolDownSteps > last.shoveCoolDownSteps &&
      pawn.shoveCoolDownSteps > shoveCoolDown / 2;
    if (hasShoved) speaker.play(moves.shove, place);
    if (pawn.staggerSteps > last.staggerSteps) {
      speaker.play(moves.hit, { ...place, pitch });
    }
  }

  /** Without a scene, nobody sees the feet, so an even pace will do. */
  #walk(position: number, pawn: Pawn, elapsedMs: number): void {
    const name = this.#cast[position];
    const speed = Math.hypot(pawn.velocityX, pawn.velocityZ);
    const isWalking =
      pawn.velocityY === 0 && pawn.staggerSteps === 0 && speed > slowestStep;
    if (!name || !isWalking) {
      // Whoever starts walking puts down the first foot soon.
      this.#strides[position] = 0.6;
      return;
    }
    const stride =
      (this.#strides[position] ?? 0) +
      (speed * stepsPerMeter[name] * elapsedMs) / 1000;
    if (stride >= 1) this.step(position);
    this.#strides[position] = stride % 1;
  }

  #placeOf(position: number, pawn: Pawn): { volume: number; pan: number } {
    const volume = position === this.#own ? 1 : othersVolume;
    return { volume, pan: this.#findPan(pawn) };
  }

  /** From where somebody is to be heard, by the position of their pawn. */
  panOf(position: number): number {
    const pawn = this.#before?.pawns[position];
    return pawn ? this.#findPan(pawn) : 0;
  }

  #findPan(pawn: Pawn): number {
    const now = this.#before;
    if (!now || !this.#game.findPan) return panOf(pawn.x, usualHalfWidth);
    return this.#game.findPan(pawn, now, this.#own);
  }
}
