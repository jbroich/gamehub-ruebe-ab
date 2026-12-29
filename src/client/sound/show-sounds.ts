import type { ShowEvent } from "../../shared/board.ts";
import type { CharacterName } from "../characters.ts";
import {
  beats,
  shareWhenCounted,
  type StageMoment,
} from "../ending/stage-moment.ts";
import type { SoundDesign } from "./design.ts";
import * as board from "./effects/board.ts";
import * as finale from "./effects/finale.ts";
import * as goods from "./effects/goods.ts";
import { type Cue, finaleDesigns, planAct } from "./finale-sounds.ts";
import type { MusicRequest } from "./music/band.ts";
import { winning } from "./music/finale.ts";
import type { Piece } from "./music/piece.ts";
import { sneak } from "./music/sneak.ts";
import type { PlayOptions, Speaker } from "./speaker.ts";

/** Everything that has to be recorded before the show begins. */
export const showDesigns: readonly SoundDesign[] = [
  ...finaleDesigns,
  goods.crateLands,
  board.assembly,
  board.crash,
  board.dieHit,
  board.duelStarts,
  board.flagFalls,
  board.flagSticks,
  board.payday,
  board.plunge,
  board.pounding,
  board.shrug,
  board.swap,
  board.takeover,
];

export const showMusic: readonly Piece[] = [sneak, winning];

/** What the band does. Whenever everybody holds their breath, it does as well. */
export type ShowMood = "SNEAKING" | "SILENT" | "WINNING";

export function findShowMood({ step, share }: StageMoment): ShowMood {
  switch (step.type) {
    case "WINNER_REVEALED":
      return "WINNING";
    case "DECIDER_STARTED":
      return "SILENT";
    case "AWARD_COUNTED":
      return share >= beats.race.until ? "SILENT" : "SNEAKING";
    default:
      return "SNEAKING";
  }
}

export const showRequests: Readonly<Record<ShowMood, MusicRequest>> = {
  SNEAKING: { isInFront: true, piece: sneak, volume: 0.8 },
  SILENT: { isInFront: true },
  WINNING: { isInFront: true, piece: winning, fromBar: 0 },
};

/** More ticks than this per second would only be a rattle. */
const shortestTickSeconds = 0.06;

/** One tick for everybody who is still counting, higher and higher. */
function planRace(most: number, seconds: number): Cue[] {
  const cues: Cue[] = [];
  let latest = -Infinity;
  for (let count = 1; count <= most; count++) {
    const at = shareWhenCounted(most, count) * seconds;
    if (at - latest < shortestTickSeconds) continue;
    latest = at;
    const pitch = 0.8 + 0.7 * (count / most);
    cues.push({ at, design: finale.coinCounted, options: { pitch } });
  }
  const over = beats.race.until * seconds + 0.12;
  return [...cues, { at: over, design: finale.titleHits }];
}

/** Knuckles on a barrel, faster and louder, until they stop all of a sudden. */
function planDrumRoll(from: number, until: number): Cue[] {
  const knocks: Cue[] = [];
  let pause = 0.17;
  for (let at = from; at < until; at += pause) {
    const progress = (at - from) / (until - from);
    const options: PlayOptions = {
      volume: 0.35 + 0.6 * progress,
      pitch: 0.72 + 0.22 * progress,
    };
    knocks.push({ at, design: board.dieHit, options });
    pause = Math.max(0.06, pause * 0.95);
  }
  return knocks;
}

/**
 * Everything that is to be heard in one step, in the order of time.
 * @param seconds How long it takes.
 */
export function planShowSounds(
  step: ShowEvent,
  {
    seconds,
    cast,
  }: {
    seconds: number;
    /** By the number of the figure. */
    cast: readonly CharacterName[];
  },
): Cue[] {
  const hit = (at: number): Cue => ({ at, design: finale.titleHits });
  switch (step.type) {
    case "SHOW_STARTED":
      return [{ at: beats.start.opensAt * seconds, design: finale.shutter }];
    case "AWARDS_MISSING":
      return [hit(0), { at: 0.3, design: board.shrug }];
    case "AWARD_ANNOUNCED":
      return [{ at: 0, design: board.assembly }, hit(0.1)];
    case "AWARD_COUNTED":
      return planRace(Math.max(...step.counts), seconds);
    case "AWARD_GIVEN": {
      const { leavesAt, landsAt } = beats.gift;
      return [
        { at: 0, design: board.takeover },
        { at: 0.12, design: board.pounding },
        { at: leavesAt * seconds, design: board.flagFalls },
        { at: landsAt * seconds + 0.05, design: board.flagSticks },
      ];
    }
    case "RECKONING_STARTED":
      return [
        hit(0),
        { at: beats.reckoning.darkAt * seconds, design: board.plunge },
      ];
    case "PLACE_REVEALED":
      return [
        hit(beats.place.litAt * seconds),
        ...step.figures.map((figure, index): Cue => ({
          at: beats.place.hitAt * seconds + index * 0.12,
          design: figure % 3 === 1 ? finale.eggCracks : finale.splat,
        })),
      ];
    case "DECIDER_STARTED":
      return planDrumRoll(0.25, beats.decider.silentAt * seconds);
    case "WINNER_REVEALED":
      return [
        { at: 0, design: finale.titleHits },
        { at: 0.02, design: board.crash },
        { at: 0.1, design: board.payday },
        { at: 0.2, design: board.pounding },
        ...step.figures.flatMap((figure) => {
          const name = cast[figure];
          const volume = 1 / Math.sqrt(step.figures.length);
          return (name ? planAct(name) : []).map((cue) => ({
            ...cue,
            options: { ...cue.options, volume },
          }));
        }),
      ].toSorted((one, other) => one.at - other.at);
  }
}

/** Whoever opens the page this late does not hear what was before. */
const latestStart = 0.35;

/** Lets the show be heard, in time with what is to be seen. */
export class ShowListener {
  readonly #speaker: Speaker;
  readonly #cast: readonly CharacterName[];
  #step: ShowEvent | undefined;
  #cues: Cue[] = [];
  #isMoving = false;
  /** Of everybody together. */
  #crateCount: number | undefined;

  constructor(options: { speaker: Speaker; cast: readonly CharacterName[] }) {
    this.#speaker = options.speaker;
    this.#cast = options.cast;
  }

  /**
   * Has to be called for every frame.
   * @param lengthMs How long the whole step takes.
   */
  hear({ step, seconds, actors }: StageMoment, lengthMs: number): void {
    if (step !== this.#step) {
      this.#step = step;
      const cues = planShowSounds(step, {
        seconds: lengthMs / 1000,
        cast: this.#cast,
      });
      const heardFrom = seconds < latestStart ? 0 : seconds;
      this.#cues = cues.filter(({ at }) => at >= heardFrom);
    }
    while (this.#cues[0] && this.#cues[0].at <= seconds) {
      const [{ design, options }] = this.#cues as [Cue];
      this.#cues.shift();
      this.#speaker.play(design, options);
    }
    this.#hearCrates(actors);
    const isMoving = actors.some(({ detour }) => Math.abs(detour) > 0.01);
    if (isMoving && !this.#isMoving) this.#speaker.play(board.swap);
    this.#isMoving = isMoving;
  }

  /** However many land at the same time, it is a single blow. */
  #hearCrates(actors: StageMoment["actors"]): void {
    const counts = actors.map(
      ({ boughtCount, giftCount }) => boughtCount + giftCount,
    );
    const crateCount = counts.reduce((sum, count) => sum + count, 0);
    const before = this.#crateCount ?? crateCount;
    this.#crateCount = crateCount;
    if (crateCount <= before) return;
    const pitch = 0.85 + Math.max(...counts) * 0.06;
    this.#speaker.play(goods.crateLands, { pitch, volume: 0.8 });
  }
}
