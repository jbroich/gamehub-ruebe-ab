import {
  type BoardEvent,
  type BoardView,
  watchMs,
} from "../../shared/board.ts";
import { district } from "../../shared/map.ts";
import { characterNameOf } from "../characters.ts";
import { type Cue, Director } from "../scene/board/director.ts";
import {
  cashDelayMs,
  cashFlightMs,
  cashFlightPerBundleMs,
  countBundles,
  crowbarBlowMs,
  flagDropMs,
  turfDealtMs,
  flagRemovalMs,
  glueFallsMs,
  glueLandsMs,
  grabMs,
  handoverFlightMs,
  lockDropMs,
  lockFallsMs,
  planHandover,
  towerBlowsMs,
  trapTimes,
  potDropMs,
  itemShownMs,
  slipMs,
  soapLandsMs,
  tradeGivenMs,
  tradeTakenMs,
} from "../scene/board/timing.ts";
import {
  crateLandsMs,
  judge,
  reactionMsOf,
  throwPlans,
  touchesOf,
} from "../scene/board/throws.ts";
import type { FigureName } from "../scene/figures/cast.ts";
import type { SoundDesign } from "./design.ts";
import * as board from "./effects/board.ts";
import * as house from "./effects/house.ts";
import { steps } from "./effects/steps.ts";
import * as throws from "./effects/throws.ts";
import type { PlayOptions, Speaker } from "./speaker.ts";

/** On the board, only one of them walks, and everybody watches. */
const stepVolume = 0.9;
/** Whatever happens to others is a bit quieter than the same for yourself. */
const othersVolume = 0.7;
/** A sound that comes later than this does not fit the picture any longer. */
const latestMs = 250;

/** What sounds during an event, in milliseconds after it began. */
export interface PlannedSound extends PlayOptions {
  readonly at: number;
  readonly design: SoundDesign;
  /** Who it comes from. Sounds from where this figure stands. */
  readonly figure?: number;
}

/** Everything the board can play, to record it before the first turn. */
export const boardDesigns: readonly SoundDesign[] = [
  ...Object.values(house),
  ...Object.values(steps),
  ...Object.values(board),
  ...Object.values(throws),
];

/** Who listens, and who of the gang everybody is. */
export interface Seats {
  /** The own figure */
  readonly you: number;
  /** The position in `gang`, by the number of the figure. */
  readonly characters: readonly number[];
}

/** What belongs to each throw, compared to when the first die leaves. */
const throwSounds: Readonly<
  Record<FigureName, readonly Omit<PlannedSound, "figure">[]>
> = {
  KNARZ: [
    {
      at: crateLandsMs - throwPlans.KNARZ.releaseMs,
      design: throws.crateLands,
    },
    { at: 0, design: throws.crateSmashed },
  ],
  ZUNDER: [
    { at: -400, design: throws.deepBreath },
    { at: -40, design: throws.diceSpat },
  ],
  BARON: [
    { at: -330, design: throws.sleeveShaken },
    { at: 0, design: throws.diceFlicked },
  ],
  SPLITTER: [{ at: 0, design: throws.diceKicked }],
  LOCKE: [
    { at: -300, design: throws.bagTurned },
    { at: 0, design: throws.bagEmptied },
  ],
  KOLBEN: [
    { at: -400, design: throws.cornSizzles },
    { at: 0, design: throws.cornBursts },
  ],
};

/** What the dice are worth, in case somebody does not look. */
const verdicts = {
  HIGH: throws.highNumber,
  LOW: throws.lowNumber,
  DOUBLE: throws.sameNumber,
} as const;

/** The throw, every die that touches the ground, and what it is worth. */
function planThrow(
  figure: number,
  name: FigureName,
  dice: readonly number[],
): PlannedSound[] {
  const plan = throwPlans[name];
  const verdict = judge(dice);
  const at = reactionMsOf(plan, dice.length);
  return [
    ...throwSounds[name].map((sound) => ({
      ...sound,
      at: Math.max(0, plan.releaseMs + sound.at),
      figure,
    })),
    ...dice.flatMap((_, die) =>
      touchesOf(plan, die).map((touch, index) => ({
        at: touch,
        design: board.dieHit,
        volume: 0.95 * 0.65 ** index,
        pitch: (1 + die * 0.13) * (1 + index * 0.07),
      })),
    ),
    ...(verdict === "FAIR" ? [] : [{ at, design: verdicts[verdict] }]),
  ];
}

/** Somebody gets cash, bundle by bundle. */
function listCatches(figure: number, amount: number): PlannedSound[] {
  const count = countBundles(amount);
  const flightMs = cashFlightMs + count * cashFlightPerBundleMs;
  return Array.from({ length: count }, (_, index) => ({
    at: index * cashDelayMs + flightMs,
    design: board.cashCaught,
    figure,
    pitch: 1 + index * 0.06,
  }));
}

/** Bundle by bundle, one loses it, and then the other one catches it. */
function listHandover(
  giver: number,
  taker: number,
  amount: number,
): PlannedSound[] {
  const { count, delay, leavesAt, fallsAt } = planHandover(amount);
  const isThere = fallsAt + (count - 1) * delay + handoverFlightMs;
  const bundles = Array.from({ length: count }, (_, index) => index).flatMap(
    (index) => [
      {
        at: leavesAt + index * delay,
        design: board.cashPaid,
        figure: giver,
        volume: 0.8,
      },
      {
        at: fallsAt + index * delay + handoverFlightMs,
        design: board.cashCaught,
        figure: taker,
        pitch: 1 + index * 0.06,
      },
    ],
  );
  return [
    ...bundles,
    { at: isThere + 60, design: board.cashRegister, figure: taker },
  ];
}

/** Everybody hears the same events, because everybody sees them. */
export function planSounds(
  event: BoardEvent,
  { you, characters }: Seats,
): readonly PlannedSound[] {
  const volumeFor = (...figures: number[]) =>
    figures.includes(you) ? 1 : othersVolume;
  switch (event.type) {
    case "TURN_STARTED": {
      const isOwn = event.figure === you;
      return [{ at: 0, design: isOwn ? board.ownTurn : board.otherTurn }];
    }
    case "ROLLED":
      return planThrow(
        event.figure,
        characterNameOf(characters[event.figure] ?? 0),
        event.dice,
      );
    case "PICKED":
      return [
        { at: 0, design: board.diePicked },
        { at: 60, design: board.dieRejected },
        // The chosen one comes down in front of the feet.
        { at: 330, design: board.dieHit, volume: 0.8, pitch: 1.2 },
      ];
    case "DECIDED":
      return event.choice === "PASS"
        ? []
        : [{ at: 0, design: board.diePicked, volume: 0.6 }];
    case "STEPPED": {
      const name = characterNameOf(characters[event.figure] ?? 0);
      const { figure } = event;
      return [
        {
          at: watchMs.STEPPED,
          design: steps[name],
          figure,
          volume: stepVolume,
        },
      ];
    }
    case "CASH_FOUND": {
      const { figure, amount } = event;
      const volume = volumeFor(figure);
      return [
        { at: 0, design: board.cashFlies, figure, volume },
        ...listCatches(figure, amount).map((one) => ({ ...one, volume })),
      ];
    }
    case "TOLL_PAID": {
      const { figure, owner, amount } = event;
      if (amount === 0) return [];
      const volume = volumeFor(figure, owner);
      return listHandover(figure, owner, amount).map((one) => ({
        ...one,
        volume: volume * (one.volume ?? 1),
      }));
    }
    // The flag falls as soon as the camera is there.
    case "TURF_DEALT": {
      const { figure } = event;
      const landsAt = turfDealtMs + flagDropMs;
      return [
        { at: turfDealtMs, design: board.flagFalls, figure },
        { at: landsAt, design: board.flagSticks, figure },
        { at: landsAt + 180, design: board.ownTurf, figure },
      ];
    }
    case "TURF_CLAIMED": {
      const { figure } = event;
      return [
        { at: 0, design: board.cashPaid, figure, volume: 0.6 },
        { at: 0, design: board.flagFalls, figure },
        { at: flagDropMs, design: board.flagSticks, figure },
      ];
    }
    case "TURF_TAKEN_OVER": {
      const { figure } = event;
      const fallsAt = grabMs + flagRemovalMs;
      return [
        { at: grabMs, design: board.flagTorn, figure },
        { at: fallsAt, design: board.flagFalls, figure },
        { at: fallsAt + flagDropMs, design: board.flagSticks, figure },
        { at: fallsAt + flagDropMs + 170, design: board.takeover },
      ];
    }
    case "TURF_EXTENDED": {
      const { figure } = event;
      return [
        { at: 0, design: board.cashPaid, figure, volume: 0.6 },
        ...towerBlowsMs.map((at, blow) => ({
          at,
          design: board.towerHammered,
          figure,
          pitch: 0.8 + blow * 0.15,
        })),
        { at: (towerBlowsMs.at(-1) ?? 0) + 120, design: board.ownTurf, figure },
      ];
    }
    case "OWN_TURF_VISITED":
      return [{ at: 0, design: board.ownTurf, figure: event.figure }];
    case "TURF_TOO_EXPENSIVE":
      return [{ at: 0, design: board.denied, figure: event.figure }];
    case "SWAPPED": {
      const landing = { at: watchMs.SWAPPED, design: board.crash, volume: 0.6 };
      return [
        { at: 0, design: board.swap, pan: -0.6 },
        { at: 40, design: board.swap, pan: 0.6, pitch: 1.12, volume: 0.8 },
        { ...landing, figure: event.figure },
        { ...landing, at: watchMs.SWAPPED - 30, pitch: 1.2, volume: 0.45 },
      ];
    }
    case "TRAPPED":
      return planTrap(event.from);
    case "PASSED":
      return [{ at: 0, design: board.shrug, figure: event.figure }];
    case "ITEM_BOUGHT": {
      const { figure } = event;
      const volume = volumeFor(figure);
      return [
        { at: 0, design: board.cashPaid, figure, volume },
        { at: 420, design: board.ownTurf, figure, volume },
      ];
    }
    case "KIOSK_USELESS":
      return [{ at: 0, design: board.denied, figure: event.figure }];
    case "THIRD_DIE_USED":
      return [{ at: 0, design: board.diePicked, figure: event.figure }];
    case "TURF_LOCKED":
      return [
        { at: 0, design: board.diePicked, figure: event.figure },
        { at: lockFallsMs, design: board.flagFalls, volume: 0.6 },
        { at: lockFallsMs + lockDropMs, design: board.ownTurf },
        {
          at: lockFallsMs + lockDropMs + 180,
          design: board.lockSnaps,
          pitch: 1.3,
        },
      ];
    case "CROWBAR_USED":
      return [
        { at: 0, design: board.diePicked, figure: event.figure },
        {
          at: crowbarBlowMs - 80,
          design: board.lockForced,
          figure: event.figure,
        },
      ];
    case "CART_RIDDEN":
      return [
        { at: 0, design: board.cartRolls, figure: event.figure },
        { at: watchMs.CART_RIDDEN - 60, design: board.crash, volume: 0.6 },
      ];
    case "GLUE_SPILLED":
      return [
        { at: 0, design: board.diePicked, figure: event.figure },
        {
          at: glueFallsMs,
          design: board.plunge,
          figure: event.other,
          pitch: 1.4,
        },
        { at: glueLandsMs, design: board.glueSpilled, figure: event.other },
      ];
    case "GLUE_FELT":
      return [{ at: 0, design: board.letdown, figure: event.figure }];
    case "LONG_FINGERS_USED":
    case "LOADED_DIE_USED":
      return [{ at: 0, design: board.diePicked, figure: event.figure }];
    case "CASH_STOLEN": {
      const volume = volumeFor(event.figure, event.other);
      return listHandover(event.other, event.figure, event.amount).map(
        (one) => ({ ...one, volume: volume * (one.volume ?? 1) }),
      );
    }
    case "SOAP_LAID":
      return [
        { at: 0, design: board.diePicked, figure: event.figure },
        { at: soapLandsMs, design: board.glueSpilled, figure: event.figure },
      ];
    case "SOAP_SLIPPED":
      return [
        { at: 0, design: board.plunge, figure: event.figure, pitch: 1.5 },
        { at: slipMs, design: board.crash, figure: event.figure, volume: 0.7 },
        { at: slipMs + 250, design: board.letdown, figure: event.figure },
      ];
    case "BET_PLACED":
      return [
        { at: 0, design: board.diePicked, figure: event.figure },
        { at: itemShownMs + 500, design: board.ownTurf, figure: event.other },
      ];
    case "BET_WON": {
      const volume = volumeFor(event.figure);
      const catches = listCatches(event.figure, event.amount);
      return [
        ...catches.map((one) => ({ ...one, volume })),
        {
          at: (catches.at(-1)?.at ?? 0) + 60,
          design: board.cashRegister,
          figure: event.figure,
          volume,
        },
      ];
    }
    case "BET_LOST":
      return [{ at: 0, design: board.letdown, figure: event.figure }];
    case "TURFS_TRADED":
      return [
        { at: 0, design: board.diePicked, figure: event.figure },
        { at: itemShownMs, design: board.cartRolls, volume: 0.7 },
        ...[tradeTakenMs, tradeGivenMs].flatMap((at) => [
          { at, design: board.flagTorn },
          { at: at + flagRemovalMs, design: board.flagFalls },
          { at: at + flagRemovalMs + flagDropMs, design: board.flagSticks },
        ]),
      ];
    case "TURF_BARRED":
      return [{ at: 0, design: board.denied, figure: event.figure }];
    case "DUEL_STARTED":
      return [{ at: 0, design: board.duelStarts }];
    case "STEW_STARTED":
      return [
        { at: 0, design: board.assembly },
        { at: potDropMs, design: board.potLands, figure: event.figure },
        { at: potDropMs + 60, design: board.flagSticks, pitch: 0.7 },
      ];
    case "TEAMS_DRAWN":
      return [{ at: 0, design: board.duelStarts }];
    case "STEW_LEFTOVERS":
      return [
        { at: 0, design: board.shrug, figure: event.figure },
        ...listCatches(event.figure, event.amount),
      ];
    case "DUEL_WON":
      return [
        { at: 0, design: board.pounding },
        ...listHandover(event.loser, event.winner, event.amount),
      ];
    case "DUEL_DRAWN":
      return [{ at: 0, design: board.letdown }];
    case "MINIGAME_STARTED":
      return [{ at: 0, design: board.assembly }];
    case "PAID_OUT": {
      // Everybody gets paid at once, so only the winner brings the bucket.
      const { figure, amount, placement } = event;
      const volume = figure === you ? 1 : 0.45;
      return [
        ...(placement === 1 ? [{ at: 0, design: board.payday }] : []),
        ...listCatches(figure, amount).map((one) => ({ ...one, volume })),
      ];
    }
    case "ROUND_STARTED":
      return event.isLast ? [{ at: 0, design: board.duelStarts }] : [];
    // The show has sounds of its own, see `show-sounds.ts`.
    case "SHOW_STARTED":
    case "AWARDS_MISSING":
    case "AWARD_ANNOUNCED":
    case "AWARD_COUNTED":
    case "AWARD_GIVEN":
    case "RECKONING_STARTED":
    case "PLACE_REVEALED":
    case "DECIDER_STARTED":
    case "WINNER_REVEALED":
    case "FINISHED":
      return [];
  }
}

/** The forklift only drives in the market, all other pads have a trapdoor. */
function planTrap(from: number): PlannedSound[] {
  const wholeMs = watchMs.TRAPPED;
  const turnMs = trapTimes.turn * wholeMs;
  const restMs = wholeMs - turnMs;
  if (district[from]?.area === "MARKET") {
    return [
      { at: 0, design: board.forklift },
      { at: turnMs, design: board.plunge },
      { at: turnMs + trapTimes.dropped * restMs, design: board.crash },
    ];
  }
  return [
    { at: 0, design: board.trapdoor },
    { at: turnMs, design: board.spitOut },
    { at: turnMs + trapTimes.spatOut * restMs, design: board.crash },
  ];
}

/**
 * Plays what belongs to the events of the board, in the moment in which the
 * scene shows it. Follows the director, like everything else on the board.
 */
export class BoardSounds {
  readonly #speaker: Speaker;
  readonly #seats: Seats;
  /** What is still to come of each event */
  readonly #plans = new Map<Cue, PlannedSound[]>();
  readonly #known = new WeakSet<Cue>();

  constructor(speaker: Speaker, seats: Seats) {
    this.#speaker = speaker;
    this.#seats = seats;
  }

  /**
   * Has to be called for every frame.
   * @param findPan From -1 to 1, where a figure is to be seen
   */
  follow(
    director: Pick<Director, "running" | "ageOf">,
    findPan: (figure: number) => number = () => 0,
  ): void {
    for (const cue of director.running) {
      if (this.#known.has(cue)) continue;
      this.#known.add(cue);
      const sounds = planSounds(cue.event, this.#seats);
      this.#plans.set(
        cue,
        sounds.toSorted((one, other) => one.at - other.at),
      );
    }
    /** Two winners are paid at once, but there is only one bucket of change. */
    const played = new Set<SoundDesign>();
    // Some sounds belong to the very end of an event that is over by now.
    for (const [cue, sounds] of this.#plans) {
      const age = director.ageOf(cue);
      while (sounds[0] && sounds[0].at <= age) {
        const { at, design, figure, ...options } = sounds[0];
        sounds.shift();
        if (age - at > latestMs || played.has(design)) continue;
        if (design.isImportant) played.add(design);
        const pan = figure === undefined ? 0 : findPan(figure);
        this.#speaker.play(design, { pan, ...options });
      }
      if (sounds.length === 0) this.#plans.delete(cue);
    }
  }
}

/** Takes the place of the scene for whoever cannot see it. */
export class BlindShow {
  readonly #director: Director;
  readonly #sounds: BoardSounds;

  constructor(sounds: BoardSounds, board: BoardView, now: number) {
    this.#sounds = sounds;
    this.#director = new Director(board, now);
  }

  receive(board: BoardView, events: readonly BoardEvent[], now: number): void {
    this.#director.receive(board, events, now);
  }

  advance(now: number): void {
    this.#director.advance(now);
    this.#sounds.follow(this.#director);
  }
}
