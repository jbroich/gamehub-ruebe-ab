import type { CharacterName } from "../characters.ts";
import type { FinaleMoment } from "../minigames/finale/finale-moment.ts";
import { beats, planMissiles } from "../minigames/finale/plan.ts";
import { planStage } from "../scene/finale/stage-plan.ts";
import type { SoundDesign } from "./design.ts";
import * as effects from "./effects/finale.ts";
import * as frame from "./effects/frame.ts";
import { panOf, type PlayOptions, type Speaker } from "./speaker.ts";

/** Everything that has to be recorded before the game is over. */
export const finaleDesigns: readonly SoundDesign[] = Object.values(effects);

interface Cue {
  /** In seconds since the game was decided. */
  readonly at: number;
  readonly design: SoundDesign;
  readonly options?: PlayOptions;
}

/** In meters, from the middle of the stage to the edge of the picture. */
const halfWidth = 6;
/** The shutter needs a moment to come down, and it has to hit in time. */
const shutterLead = 0.25;
/** Up to fifteen tomatoes must not drown the fanfare. */
const missileVolume = 0.75;

function planAct(name: CharacterName): Cue[] {
  switch (name) {
    case "KNARZ":
      return [{ at: beats.KNARZ.crushes, design: effects.crateCrushed }];
    case "ZUNDER":
      return [{ at: beats.ZUNDER.spitsFrom, design: effects.fireSpit }];
    case "BARON":
      return [
        { at: beats.BARON.flings, design: effects.coatFlies },
        { at: beats.BARON.flicks, design: effects.coinFlicked },
      ];
    case "SPLITTER":
      return beats.SPLITTER.strokes.map((at, index) => ({
        at,
        design: effects.shovelStroke,
        options: { pitch: [1, 1.19, 1, 0.89, 1.19, 1][index] },
      }));
    case "LOCKE":
      return [
        ...beats.LOCKE.swings.map((at) => ({ at, design: effects.bagSwings })),
        { at: beats.LOCKE.slams, design: effects.bagSlams },
      ];
    case "KOLBEN":
      return beats.KOLBEN.pops.map((at, index) => ({
        at,
        design: effects.cornPops,
        options: { pitch: 1 + index * 0.08 },
      }));
  }
}

function findFanfare(winners: readonly number[], own: number, isDraw: boolean) {
  if (own < 0 || isDraw) return frame.finish;
  return winners.includes(own) ? frame.victory : frame.defeat;
}

/** Everything that is to be heard until the end, in the order of time. */
function planCues(
  { plan, groups, coins }: FinaleMoment,
  own: number,
  cast: readonly CharacterName[],
): Cue[] {
  const { stageAt, titleAt, paidAt, payingSeconds } = plan;
  const [winners = []] = groups;
  const isDraw = groups.length < 2;
  const { places } = planStage(groups);
  const panFor = (position: number) =>
    panOf(places[position]?.x ?? 0, halfWidth);
  const acts = isDraw
    ? []
    : winners.flatMap((position) => {
        const name = cast[position];
        if (!name) return [];
        // Five of them at once are loud enough.
        const volume = 1 / Math.sqrt(winners.length);
        return planAct(name).map((cue) => ({
          ...cue,
          at: stageAt + cue.at,
          options: { ...cue.options, volume, pan: panFor(position) },
        }));
      });
  const missiles = planMissiles(groups, plan).map(
    ({ kind, target, number, landsAt }) => ({
      at: landsAt,
      design: kind === "EGG" ? effects.eggCracks : effects.splat,
      options: {
        volume: missileVolume,
        pan: panFor(target),
        pitch: 1.08 - number * 0.09,
      },
    }),
  );
  // Only the largest pile is to be heard, the others land at the same time.
  const pile = coins.filter(({ to }) => to === winners[0]);
  const counted = pile.map(({ landsAt }, index) => ({
    at: paidAt + landsAt,
    design: effects.coinCounted,
    // Gets higher, as the numbers do.
    options: { pitch: 0.85 + index * 0.05, volume: 0.8 },
  }));
  return [
    { at: 0, design: effects.finalWhistle },
    { at: stageAt - shutterLead, design: effects.shutter },
    { at: stageAt + 0.05, design: findFanfare(winners, own, isDraw) },
    { at: titleAt, design: effects.titleHits },
    ...acts,
    ...missiles,
    ...counted,
    { at: paidAt + payingSeconds + 0.08, design: effects.paidOut },
  ].toSorted((one, other) => one.at - other.at);
}

/** Whoever comes later than this does not hear the whistle any more. */
const latestStart = 0.4;

/** Lets the end of a game be heard, in time with what is to be seen. */
export class FinaleListener {
  readonly #speaker: Speaker;
  readonly #own: number;
  readonly #cast: readonly CharacterName[];
  #cues: Cue[] | undefined;

  constructor(options: {
    speaker: Speaker;
    /** The position of the own pawn, or -1. */
    own: number;
    /** Who takes part, in the order of the pawns. */
    cast: readonly CharacterName[];
  }) {
    this.#speaker = options.speaker;
    this.#own = options.own;
    this.#cast = options.cast;
  }

  /** Has to be called for every frame once the game is decided. */
  hear(moment: FinaleMoment): void {
    const { seconds } = moment;
    if (!this.#cues) {
      const cues = planCues(moment, this.#own, this.#cast);
      const heardFrom = seconds < latestStart ? 0 : seconds;
      this.#cues = cues.filter(({ at }) => at >= heardFrom);
    }
    while (this.#cues[0] && this.#cues[0].at <= seconds) {
      const [{ design, options }] = this.#cues as [Cue];
      this.#cues.shift();
      this.#speaker.play(design, options);
    }
  }
}
