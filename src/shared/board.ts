import { district, homes, startPad, type Pad } from "./map.ts";

/** Every number of the rules. Starting values, see PLAN.md 3.1. */
export const rules = {
  fewestFigures: 2,
  mostFigures: 6,
  roundChoices: [5, 8, 12],
  dieFaces: 6,
  startCash: 10,
  cashPadGain: 3,
  /** What is still in the pot for whoever comes second in the same round. */
  stewLeftovers: 2,
  turfPrice: 8,
  /** What a takeover costs on top of what the owner paid. */
  takeoverSurcharge: 4,
  /** What a watchtower costs, once per turf. */
  extensionPrice: 10,
  /** As how many turfs one with a watchtower counts. */
  extendedWorth: 2,
  /** Doubles with a watchtower. */
  toll: 2,
  /** As long as the turf has a padlock. */
  lockedToll: 4,
  /** As much as the second place of a minigame with six, for half a minute. */
  duelStake: 5,
  /** What the kiosk charges. Turfs have to remain the main thing. */
  itemPrices: {
    THIRD_DIE: 2,
    PADLOCK: 2,
    CROWBAR: 2,
    HAND_CART: 4,
    GLUE: 2,
    LONG_FINGERS: 3,
    SOAP: 2,
    LOADED_DIE: 3,
    BETTING_SLIP: 2,
    MOVING_VAN: 4,
  },
  /** How many different items lie on the counter whenever somebody comes by. */
  itemsOnOffer: 3,
  mostItems: 2,
  /** The round in which it is put on counts, too. */
  padlockRounds: 3,
  /** How many pads away a turf may be that the hand cart reaches. */
  handCartReach: 8,
  /** What somebody loses to long fingers, unless they have less. */
  loot: 5,
  /** For whoever knew who would win the next minigame. */
  betPrize: 6,
  /** Between so many turfs of each side, whoever has a moving van may choose. */
  vanChoices: 5,
  /** How many of the awards are handed out in the end. Each counts as a turf. */
  awardCount: 2,
  /**
   * For the first to the last place of a minigame, from two figures to six. The
   * winner always gets the price of a turf, however many figures there are.
   */
  payouts: [
    [8, 5],
    [8, 4, 2],
    [8, 4, 2, 1],
    [8, 5, 3, 2, 1],
    [8, 5, 3, 2, 1, 0],
  ],
  /**
   * For everybody of the winning and of the losing team, however large they are.
   * Both sides win about equally often, so nobody earns more on average because
   * of the side they were put on. Less than in a minigame of its own, because it
   * comes on top of the one at the end of the round.
   */
  teamPayouts: { winner: 5, loser: 1 },
  /**
   * So long, every step of the show after the last round stays at least, however
   * quickly everybody wants to go on.
   */
  leastShowMs: 900,
  /** Leaves a moment to see where a walk has ended. */
  arrivalMs: 250,
} as const;

/**
 * How fast the board goes on, for the host to choose. Minigames know nothing of
 * it. `BRISK` is for whoever knows the game: nothing lasts longer than it takes
 * to see it.
 */
export const tempos = {
  EASY: {
    walkStretch: 1.25,
    readingMs: 2200,
    thoughtMsPerOption: 500,
    firstDecisionLimitMs: 45_000,
    decisionLimitMs: 30_000,
  },
  NORMAL: {
    walkStretch: 1.15,
    readingMs: 1100,
    thoughtMsPerOption: 250,
    firstDecisionLimitMs: 40_000,
    decisionLimitMs: 25_000,
  },
  BRISK: {
    walkStretch: 1,
    readingMs: 0,
    thoughtMsPerOption: 0,
    firstDecisionLimitMs: 30_000,
    decisionLimitMs: 20_000,
  },
} as const satisfies Record<
  string,
  {
    /** How much longer every move takes. */
    walkStretch: number;
    /** How much longer everything stays that somebody has to read. */
    readingMs: number;
    /** How much longer bots think, so that the others can read their options. */
    thoughtMsPerOption: number;
    /** In the first round, many see their options for the first time. */
    firstDecisionLimitMs: number;
    decisionLimitMs: number;
  }
>;

export type Tempo = keyof typeof tempos;

export const tempoNames = Object.keys(tempos) as Tempo[];

/**
 * What the kiosk sells. Everything is used at the beginning of the own turn,
 * except for the crowbar, which works by itself with the next takeover.
 *
 * - `THIRD_DIE`: three dice to choose from in this turn
 * - `PADLOCK`: for a few rounds, nobody takes over one own turf, and whoever
 *   walks past pays more
 * - `CROWBAR`: a takeover without the surcharge, also of a locked turf
 * - `HAND_CART`: no dice, but a ride to a turf nearby, or to the next free one
 * - `GLUE`: somebody else gets no dice in their next turn, just a single step
 * - `LONG_FINGERS`: takes some cash from somebody else
 * - `SOAP`: stays on the pad, and whoever comes by next slips and stops there
 * - `LOADED_DIE`: a single die that shows whatever its owner wants
 * - `BETTING_SLIP`: pays off if the right one wins the next minigame
 * - `MOVING_VAN`: an own turf for one of somebody else, if both are neither
 *   locked nor extended
 */
export const itemKinds = [
  "THIRD_DIE",
  "PADLOCK",
  "CROWBAR",
  "HAND_CART",
  "GLUE",
  "LONG_FINGERS",
  "SOAP",
  "LOADED_DIE",
  "BETTING_SLIP",
  "MOVING_VAN",
] as const;

export type ItemKind = (typeof itemKinds)[number];

/** What somebody may have done most often in the end. */
export const awardKinds = [
  "MINIGAMES_WON",
  "TRAPS",
  "TOLL_PAID",
  "DUELS",
  "STEPS",
  "KIOSK_CASH",
] as const;

export type AwardKind = (typeof awardKinds)[number];

/** How often, or how much, a figure did what the awards are about. */
export type Tally = Readonly<Record<AwardKind, number>>;

/** The board only knows maps as data, so that more of them can follow. */
export interface BoardMap {
  pads: readonly Pad[];
  startPad: number;
  /**
   * Turfs of which everybody owns one from the beginning, by lot. With fewer of
   * them than figures, some begin with nothing.
   */
  homes: readonly number[];
  /** Where a trap may carry someone, always into another area. */
  trapTargets: readonly number[];
}

/** Two targets per area, none of them a fork, a turf or a kiosk. */
export const districtMap: BoardMap = {
  pads: district,
  startPad,
  homes,
  trapTargets: [8, 34, 15, 41, 46, 53, 56, 58, 68, 75, 89, 94],
};

/** What decides about the worth of a turf and its toll. */
interface TurfState {
  readonly isExtended?: boolean | undefined;
  readonly lockedUntil?: number | undefined;
}

/** What everybody else pays on this turf. */
export function tollOf({ isExtended, lockedUntil }: TurfState): number {
  const toll = lockedUntil === undefined ? rules.toll : rules.lockedToll;
  return isExtended ? 2 * toll : toll;
}

/** As how many turfs it counts in the end. */
export function worthOf({ isExtended }: TurfState): number {
  return isExtended ? rules.extendedWorth : 1;
}

/** What all turfs of a figure count together, without any awards. */
export function countTurfs(
  turfs: readonly (TurfState & { readonly owner: number })[],
  figure: number,
): number {
  return turfs
    .filter(({ owner }) => owner === figure)
    .reduce((sum, turf) => sum + worthOf(turf), 0);
}

/**
 * The first three belong to every turn, the minigame to the whole round. After
 * the last round, `AWARDS` is the whole show from the awards to the winner.
 */
export type BoardPhase =
  "ROLL" | "WALK" | "PAD" | "MINIGAME" | "AWARDS" | "FINISHED";

/**
 * `TURF` and `EXTEND` are asked on the pad they are about, while walking or at
 * the end of it. `KIOSK` is about what to buy, `ITEM` about what to use before the dice are
 * rolled. All others ask what the item is used on. A moving van has two of
 * them, first which turf to get and then which one to give away for it.
 */
export const decisionKinds = [
  "DIE",
  "WAY",
  "TURF",
  "EXTEND",
  "SWAP",
  "DUEL",
  "KIOSK",
  "ITEM",
  "PADLOCK",
  "HAND_CART",
  "GLUE",
  "LONG_FINGERS",
  "LOADED_DIE",
  "BETTING_SLIP",
  "MOVING_VAN",
  "VAN_LOAD",
] as const;

export type DecisionKind = (typeof decisionKinds)[number];

/**
 * One of the options of a decision. The number is the value of a die (`DIE`,
 * `LOADED_DIE`), a pad (`WAY`, `TURF`, `EXTEND`, `PADLOCK`, `HAND_CART`,
 * `MOVING_VAN`, `VAN_LOAD`), a figure (`SWAP`, `DUEL`, `GLUE`, `LONG_FINGERS`,
 * `BETTING_SLIP`) or the position of an item in `itemKinds` (`KIOSK`, `ITEM`). With
 * `WITH_TOWER`, whoever takes a turf extends it at once (`TURF`).
 */
export type Choice = number | "WITH_TOWER" | "PASS";

export interface Decision<Option extends Choice = Choice> {
  kind: DecisionKind;
  /** Everything that is allowed. `PASS` is only in here if passing is allowed. */
  options: readonly Option[];
  /** What is chosen when the time is up. */
  fallback: Option;
  /** What is still to pay for the turf (`TURF`) or its watchtower (`EXTEND`). */
  price?: number;
  /**
   * What the figure has just paid as a toll on this turf. It counts towards the
   * takeover, so the price is already lower. Only for `TURF`.
   */
  credit?: number;
}

/**
 * A game that is played outside of the board, which only needs its ranking. In
 * a `MINIGAME`, everybody plays for themselves, in a `STEW` in two teams.
 */
export interface GameRequest {
  kind: "MINIGAME" | "STEW" | "DUEL";
  /** Who takes part. In a duel, the challenger comes first. */
  figures: readonly number[];
  /**
   * Whoever stopped at the pot, only in a `STEW`. Belongs to the smaller team, if
   * there is one.
   */
  leader?: number;
}

/** The figures of both sides. */
export type Teams = readonly (readonly number[])[];

/** The third one is only there for whoever bought it, and a loaded one is alone. */
export type Dice =
  | readonly [number]
  | readonly [number, number]
  | readonly [number, number, number];

/** The number of a figure is its position in the list. */
export interface FigureView {
  pad: number;
  cash: number;
  /** What it bought and did not use yet. Missing if it has nothing. */
  items?: readonly ItemKind[];
  /** Whether it is glued to its pad and gets no dice in its next turn. */
  isStuck?: true;
  /** Who it thinks will win the next minigame. Missing without a bet. */
  bet?: number;
  /** Only after the last round. Equal figures share the better placement. */
  placement?: number;
}

/** What the only figure is doing that may do something right now. */
export interface TurnView {
  figure: number;
  /** Missing until they are rolled. */
  dice?: Dice;
  /** Whether nobody rolls any dice in this turn, because of a cart or glue. */
  isWithoutDice?: true;
  /** The value of the chosen die. */
  picked?: number;
  /** How much of the chosen die is left to walk. */
  stepsLeft: number;
  /** What everybody is waiting for. Missing while there is nothing to decide. */
  deciding?: DecisionKind;
}

export interface TurfView {
  pad: number;
  owner: number;
  /** Everything together, including the toll of whoever comes by. */
  takeoverPrice: number;
  /** Whether it has a watchtower, which counts and takes twice as much. */
  isExtended?: true;
  /** The last round in which a padlock protects it. Missing without one. */
  lockedUntil?: number;
}

/** An award that somebody got. It counts as much as a turf. */
export interface AwardView {
  award: AwardKind;
  /** Everybody who did the most. They do not have to share. */
  figures: readonly number[];
  /** How much each of them did. */
  count: number;
}

/** Everybody who shares a place in the final ranking. */
export interface PlaceView {
  readonly placement: number;
  readonly figures: readonly number[];
}

/** Everything that belongs to the show after the last round, in this order. */
const showTypes = [
  "SHOW_STARTED",
  "AWARDS_MISSING",
  "AWARD_ANNOUNCED",
  "AWARD_COUNTED",
  "AWARD_GIVEN",
  "RECKONING_STARTED",
  "PLACE_REVEALED",
  "DECIDER_STARTED",
  "WINNER_REVEALED",
] as const;

export type ShowEvent = Extract<
  BoardEvent,
  { type: (typeof showTypes)[number] }
>;

/** The step of the show that everybody sees right now. */
export interface ShowView {
  step: ShowEvent;
  /** Of this step. Whoever opens the page later begins in the middle of it. */
  elapsedMs: number;
  lengthMs: number;
  /** How often everybody did what the award is about, once that is counted. */
  counts?: readonly number[];
  /** Everybody whose place is known by now, the last ones first. */
  revealed: readonly PlaceView[];
  /** The figures of everybody who has not asked to go on yet. */
  unready: readonly number[];
}

/** The board as one player sees it. Nothing on it is a secret. */
export interface BoardView {
  /** The figure of the player this view is for. */
  you: number;
  round: number;
  rounds: number;
  tempo: Tempo;
  phase: BoardPhase;
  /** Whether nobody can start another stew in this round. */
  isStewEaten?: true;
  /** All figures, in the order of their turns in this round. */
  order: readonly number[];
  /** Missing during the minigame and after the end. */
  turn?: TurnView;
  figures: FigureView[];
  /** Only turfs that belong to someone. */
  turfs: TurfView[];
  /** The pads on which soap lies. Missing if there is none. */
  soaps?: readonly number[];
  /** Only after the last round, and until everybody knows who has won. */
  show?: ShowView;
  /** Those that were handed out so far. Missing before the last round is over. */
  awards?: readonly AwardView[];
  /** What everybody did, by the number of the figure. Only after the awards. */
  tallies?: readonly Tally[];
  /** What this player has to decide right now. */
  decision?: Decision & { remainingMs: number };
  /**
   * What somebody else has to decide right now. Everybody sees the same offer,
   * because all of it is about what lies open on the board.
   */
  othersDecision?: Decision & { figure: number; remainingMs: number };
  /** The game the board is waiting for. */
  game?: GameRequest;
}

/**
 * What happened, in this order. Everyone may see every event. Together they
 * explain every change of position, cash and turf, so that the browser can
 * animate from them. Amounts are never negative.
 */
export type BoardEvent =
  | {
      type: "ROUND_STARTED";
      round: number;
      /** Then everybody gets to see where they stand. */
      isLast?: true;
    }
  /** Only once, before the first turn. The first one belongs to figure 0. */
  | { type: "TURF_DEALT"; figure: number; pad: number }
  | { type: "TURN_STARTED"; figure: number }
  | { type: "ROLLED"; figure: number; dice: Dice }
  | { type: "PICKED"; figure: number; die: number }
  /**
   * The answer to any other question than the one about the dice, before
   * anything comes of it. That way everybody sees it, also if it was no.
   */
  | { type: "DECIDED"; figure: number; kind: DecisionKind; choice: Choice }
  | { type: "STEPPED"; figure: number; from: number; to: number }
  /** The amount goes to the owner. It is 0 if the figure is broke. */
  | {
      type: "TOLL_PAID";
      figure: number;
      owner: number;
      pad: number;
      amount: number;
    }
  | { type: "CASH_FOUND"; figure: number; pad: number; amount: number }
  | {
      type: "TURF_CLAIMED";
      figure: number;
      pad: number;
      price: number;
      /** Whether the figure walks on afterwards. */
      isPassing?: true;
    }
  /** What the figure has just paid as a toll is not part of the price. */
  | {
      type: "TURF_TAKEN_OVER";
      figure: number;
      previousOwner: number;
      pad: number;
      price: number;
      isPassing?: true;
      /** The new owner gets the watchtower, too. */
      isExtended?: true;
    }
  /** An own turf gets a watchtower. */
  | {
      type: "TURF_EXTENDED";
      figure: number;
      pad: number;
      price: number;
      isPassing?: true;
    }
  /** Whoever stops on a turf without a choice still gets to hear why. */
  | { type: "OWN_TURF_VISITED"; figure: number; pad: number }
  | { type: "TURF_TOO_EXPENSIVE"; figure: number; pad: number; price: number }
  /** The other figure goes the opposite way. */
  | {
      type: "SWAPPED";
      figure: number;
      other: number;
      from: number;
      to: number;
    }
  | { type: "TRAPPED"; figure: number; from: number; to: number }
  /** The figure could have done something on its pad, but did not. */
  | {
      type: "PASSED";
      figure: number;
      kind: "TURF" | "SWAP" | "DUEL" | "KIOSK";
    }
  /** On the pad of a kiosk, on the way or at the end of it. */
  | {
      type: "ITEM_BOUGHT";
      figure: number;
      pad: number;
      item: ItemKind;
      price: number;
    }
  /** Whoever stops at a kiosk and cannot buy anything still gets to hear why. */
  | {
      type: "KIOSK_USELESS";
      figure: number;
      pad: number;
      /** It is closed in the last round, as nothing could be used any more. */
      reason: "BROKE" | "HANDS_FULL" | "CLOSED";
    }
  /** All of these use up the item, except for what is felt later. This one comes right before `ROLLED`. */
  | { type: "THIRD_DIE_USED"; figure: number }
  | { type: "TURF_LOCKED"; figure: number; pad: number; until: number }
  /** Comes right before `TURF_TAKEN_OVER`, whose price is already reduced. */
  | {
      type: "CROWBAR_USED";
      figure: number;
      pad: number;
      saved: number;
      hasBrokenLock: boolean;
    }
  /** Instead of the dice. Then the pad has its usual effect. */
  | { type: "CART_RIDDEN"; figure: number; from: number; to: number }
  | { type: "GLUE_SPILLED"; figure: number; other: number }
  /** Instead of the dice, whoever was glued takes a single step. */
  | { type: "GLUE_FELT"; figure: number }
  /** Comes right before `CASH_STOLEN`. */
  | { type: "LONG_FINGERS_USED"; figure: number; other: number }
  | { type: "CASH_STOLEN"; figure: number; other: number; amount: number }
  | { type: "SOAP_LAID"; figure: number; pad: number }
  /** The walk is over, and the pad has its usual effect. The soap is gone. */
  | { type: "SOAP_SLIPPED"; figure: number; owner: number; pad: number }
  /** Comes right before `ROLLED`, with a single die. */
  | { type: "LOADED_DIE_USED"; figure: number }
  /** The other one may be the figure itself. */
  | { type: "BET_PLACED"; figure: number; other: number }
  /** Once the minigame is paid, one after the other. */
  | { type: "BET_WON"; figure: number; other: number; amount: number }
  | { type: "BET_LOST"; figure: number; other: number }
  /** Both turfs have a new owner, and keep their price. */
  | {
      type: "TURFS_TRADED";
      figure: number;
      other: number;
      /** The pad of what the figure gets, and of what the other one gets. */
      taken: number;
      given: number;
    }
  /** Whoever stops on a locked turf without a crowbar cannot take it over. */
  | {
      type: "TURF_BARRED";
      figure: number;
      owner: number;
      pad: number;
      until: number;
    }
  | { type: "DUEL_STARTED"; challenger: number; opponent: number }
  /** The amount goes from the loser to the winner. */
  | { type: "DUEL_WON"; winner: number; loser: number; amount: number }
  | { type: "DUEL_DRAWN"; challenger: number; opponent: number }
  /** Whoever stops at the pot gets everybody into a game with teams at once. */
  | { type: "STEW_STARTED"; figure: number }
  /** Comes together with the game, unless the game has no teams. */
  | {
      type: "TEAMS_DRAWN";
      /** Whoever stopped at the pot. */
      figure: number;
      /** Their own team comes first. Missing if nobody may know the teams. */
      teams?: Teams;
    }
  /** Somebody else already was at the pot in this round. */
  | { type: "STEW_LEFTOVERS"; figure: number; pad: number; amount: number }
  | { type: "MINIGAME_STARTED" }
  | { type: "PAID_OUT"; figure: number; placement: number; amount: number }
  /** After the last round, everybody comes onto the stage with their turfs. */
  | { type: "SHOW_STARTED" }
  /** Everybody did everything just as often, so there is nothing to give. */
  | { type: "AWARDS_MISSING" }
  /** Up to two times. Nobody knows yet who gets it. */
  | { type: "AWARD_ANNOUNCED"; award: AwardKind }
  /** What it is about, by the number of the figure. Everybody counts along. */
  | { type: "AWARD_COUNTED"; award: AwardKind; counts: readonly number[] }
  /** Follows right after that. Everybody in the list gets a turf. */
  | ({ type: "AWARD_GIVEN" } & AwardView)
  /** From now on it is about the places, from the last one to the first. */
  | { type: "RECKONING_STARTED" }
  | ({ type: "PLACE_REVEALED" } & PlaceView)
  /** Everybody else knows their place. One of these, or all of them, has won. */
  | { type: "DECIDER_STARTED"; figures: readonly number[] }
  | { type: "WINNER_REVEALED"; figures: readonly number[] }
  /** The placement of every figure. */
  | { type: "FINISHED"; placements: readonly number[] };

/**
 * How long everybody watches an event before the next one happens, if the tempo
 * is brisk. The server waits exactly as long as the scene needs, so that the
 * show neither falls behind nor makes anybody wait for nothing.
 */
export const watchMs: Readonly<Record<BoardEvent["type"], number>> = {
  ROUND_STARTED: 0,
  // Once for everybody: the camera flies there, and then the flag comes down.
  TURF_DEALT: 2800,
  TURN_STARTED: 500,
  // Everybody has a throw of their own, see `throws.ts`.
  ROLLED: 1350,
  PICKED: 400,
  // What comes of it follows at once.
  DECIDED: 0,
  STEPPED: 380,
  // Close up, first at whoever pays and then at whoever gets it. The next two are
  // seen like that, too.
  TOLL_PAID: 3800,
  CASH_FOUND: 900,
  TURF_CLAIMED: 1000,
  TURF_TAKEN_OVER: 3200,
  TURF_EXTENDED: 900,
  // Long enough to notice that this was all.
  OWN_TURF_VISITED: 400,
  TURF_TOO_EXPENSIVE: 400,
  SWAPPED: 1200,
  TRAPPED: 2300,
  PASSED: 400,
  ITEM_BOUGHT: 650,
  KIOSK_USELESS: 500,
  THIRD_DIE_USED: 900,
  // Whoever uses an item holds it up first. Then the camera goes where it works.
  TURF_LOCKED: 2600,
  CROWBAR_USED: 1700,
  CART_RIDDEN: 1500,
  GLUE_SPILLED: 2900,
  GLUE_FELT: 900,
  LONG_FINGERS_USED: 1000,
  CASH_STOLEN: 3800,
  SOAP_LAID: 1700,
  SOAP_SLIPPED: 1500,
  LOADED_DIE_USED: 1000,
  BET_PLACED: 2300,
  BET_WON: 1500,
  BET_LOST: 1200,
  // First to one turf, and then to the other.
  TURFS_TRADED: 5200,
  TURF_BARRED: 700,
  // The server starts both games at once, because they begin with a long
  // explanation. Pages show them as soon as this is over. Kresse needs the time
  // to announce a duel.
  DUEL_STARTED: 2500,
  STEW_STARTED: 2000,
  // The game starts at once, like a duel. Everybody has to find their own name.
  TEAMS_DRAWN: 3200,
  STEW_LEFTOVERS: 900,
  MINIGAME_STARTED: 900,
  DUEL_WON: 3800,
  DUEL_DRAWN: 1300,
  PAID_OUT: 1800,
  // Every step of the show has a timetable of its own, see `stage-moment.ts`.
  SHOW_STARTED: 4200,
  AWARDS_MISSING: 3000,
  AWARD_ANNOUNCED: 3000,
  AWARD_COUNTED: 3400,
  AWARD_GIVEN: 3400,
  RECKONING_STARTED: 2200,
  PLACE_REVEALED: 1600,
  DECIDER_STARTED: 3000,
  WINNER_REVEALED: 5600,
  FINISHED: 0,
};

/** Before the last round, everybody reads where they stand. */
const lastRoundMs = 3800;

/** The same for whoever walks on afterwards, just until everything is there. */
const passingMs: Partial<Record<BoardEvent["type"], number>> = {
  TURF_CLAIMED: 300,
  TURF_EXTENDED: 500,
};

/** Whatever moves somebody. Everything else would only look like slow motion. */
const movingTypes: ReadonlySet<BoardEvent["type"]> = new Set([
  "STEPPED",
  "SWAPPED",
  "TRAPPED",
  "CART_RIDDEN",
  // Not a figure, but what one of them has to hand over
  "TOLL_PAID",
  "TURF_TAKEN_OVER",
  "DUEL_WON",
  "CASH_STOLEN",
  "TURFS_TRADED",
]);

/** How much longer the event itself takes. */
export function stretchOf({ type }: BoardEvent, tempo: Tempo): number {
  return movingTypes.has(type) ? tempos[tempo].walkStretch : 1;
}

/** How much there is to read, compared to what usually happens. */
const readingShares: Partial<Record<BoardEvent["type"], number>> = {
  // A moment of its own, or nobody would notice that a new round begins.
  ROUND_STARTED: 0.95,
  TURN_STARTED: 0.35,
  // It comes up to six times in a row.
  TURF_DEALT: 0.5,
  // Just the numbers
  ROLLED: 0.15,
  PICKED: 0.25,
  DECIDED: 0.35,
  STEPPED: 0,
  // The picture tells most of it.
  TOLL_PAID: 0.15,
  TURF_TAKEN_OVER: 0.3,
  DUEL_WON: 0.3,
  CASH_STOLEN: 0.3,
  LONG_FINGERS_USED: 0.4,
  LOADED_DIE_USED: 0.5,
  TURFS_TRADED: 0.4,
  // They have said no already.
  PASSED: 0,
  // Nothing has changed.
  OWN_TURF_VISITED: 0.4,
  // The headline is short, and everything else is explained by the game.
  DUEL_STARTED: 0.4,
  STEW_STARTED: 0.6,
  MINIGAME_STARTED: 0.4,
  // The show has a pace of its own.
  SHOW_STARTED: 0.4,
  AWARDS_MISSING: 0.4,
  AWARD_ANNOUNCED: 0.45,
  AWARD_COUNTED: 0.25,
  AWARD_GIVEN: 0.4,
  RECKONING_STARTED: 0.15,
  PLACE_REVEALED: 0.15,
  DECIDER_STARTED: 0.25,
  WINNER_REVEALED: 0.4,
  FINISHED: 0,
};

/** How long everybody gets to read what happened. */
export function readingMsOf(type: BoardEvent["type"], tempo: Tempo): number {
  return tempos[tempo].readingMs * (readingShares[type] ?? 1);
}

/** @returns how long it lasts until the next event may happen. */
export function watchMsOf(event: BoardEvent, tempo: Tempo = "BRISK"): number {
  const isPassing = "isPassing" in event && event.isPassing;
  // Whoever is broke hands nothing over, and nobody waits for it.
  const isForNothing = event.type === "TOLL_PAID" && event.amount === 0;
  const isLastRound = event.type === "ROUND_STARTED" && event.isLast;
  const briskly = isForNothing
    ? 0
    : (isPassing && passingMs[event.type]) ||
      (isLastRound ? lastRoundMs : watchMs[event.type]);
  return briskly * stretchOf(event, tempo) + readingMsOf(event.type, tempo);
}

/**
 * How long nothing else happens after an event, in milliseconds, so that
 * everybody gets what it was about. Steps and dice need none, because everybody
 * is only waiting for where they lead to.
 */
export const pauseMs: Readonly<Partial<Record<BoardEvent["type"], number>>> = {
  TOLL_PAID: 500,
  CASH_FOUND: 200,
  TURF_CLAIMED: 700,
  TURF_TAKEN_OVER: 900,
  TURF_EXTENDED: 700,
  OWN_TURF_VISITED: 300,
  TURF_TOO_EXPENSIVE: 700,
  SWAPPED: 900,
  TRAPPED: 600,
  PASSED: 200,
  ITEM_BOUGHT: 600,
  KIOSK_USELESS: 400,
  THIRD_DIE_USED: 400,
  TURF_LOCKED: 600,
  CROWBAR_USED: 600,
  CART_RIDDEN: 400,
  GLUE_SPILLED: 900,
  GLUE_FELT: 600,
  LONG_FINGERS_USED: 200,
  CASH_STOLEN: 700,
  SOAP_LAID: 400,
  SOAP_SLIPPED: 500,
  LOADED_DIE_USED: 200,
  BET_PLACED: 500,
  BET_WON: 600,
  BET_LOST: 500,
  TURFS_TRADED: 600,
  TURF_BARRED: 700,
  STEW_LEFTOVERS: 400,
  MINIGAME_STARTED: 300,
  DUEL_WON: 700,
  DUEL_DRAWN: 700,
  PAID_OUT: 900,
};

/** Whether the show after the last round is made of events like this one. */
export function isShowEvent(event: BoardEvent): event is ShowEvent {
  return (showTypes as readonly string[]).includes(event.type);
}

/** After what the server lets the next thing happen. */
export function waitMsOf(event: BoardEvent, tempo: Tempo = "BRISK"): number {
  return watchMsOf(event, tempo) + (pauseMs[event.type] ?? 0);
}
