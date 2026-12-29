import {
  type AwardView,
  type BoardView,
  countTurfs,
  type ShowEvent,
  type ShowView,
} from "../../shared/board.ts";

/**
 * When everything happens within a step of the show, as shares of it. The scene,
 * the labels and the sounds all follow this one.
 */
export const beats = {
  /** The shutter goes up, and then one crate lands after the other. */
  start: { opensAt: 0.2, firstCrateAt: 0.36, lastCrateAt: 0.78 },
  /** Everybody counts until here. The rest of the step is silence. */
  race: { from: 0.04, until: 0.7 },
  /** The turf leaves, lands below the feet, and then the order changes. */
  gift: { leavesAt: 0.18, landsAt: 0.46, movesFrom: 0.58, movesUntil: 0.86 },
  /** In the dark, all crates disappear, and everybody goes somewhere else. */
  reckoning: { darkAt: 0.3, movesUntil: 0.75 },
  /** The light goes on, the crates are back, and a tomato is on its way. */
  place: { litAt: 0.1, firstCrateAt: 0.14, lastCrateAt: 0.4, hitAt: 0.5 },
  /**
   * Those who are left get as many as all of them have. Then the drums stop, and
   * nobody breathes.
   */
  decider: { firstCrateAt: 0.1, lastCrateAt: 0.72, silentAt: 0.8 },
  /**
   * The rest of the crates, and then from close to the winner to everybody, and
   * to whoever has only almost won.
   */
  winner: {
    firstCrateAt: 0.01,
    lastCrateAt: 0.09,
    risesFrom: 0.34,
    risesUntil: 0.54,
    hitAt: 0.58,
  },
} as const;

/** How much of the step it takes from a jump to the turf, and back down. */
const hopShare = 0.07;

export type StageMood = "STAND" | "CHEER" | "SULK" | "PELTED" | "TRIUMPH";

/** One of the gang on the stage. */
export interface ActorMoment {
  /** From 0 on the left. On the way to another place, it has a fraction. */
  readonly slot: number;
  /** From -1 to 1, how far behind or in front of the others that leads. */
  readonly detour: number;
  /** The crates below the feet, by where they come from. */
  readonly boughtCount: number;
  readonly giftCount: number;
  readonly mood: StageMood;
  /** Whether the light is on this one. */
  readonly isLit: boolean;
  /** How far this one has counted. Only while everybody counts. */
  readonly count?: number;
  /**
   * How far this one jumps while the turf slides below their feet: from -1 over 0,
   * the moment in which it lands, to 1. Missing whenever they just stand.
   */
  readonly hop?: number;
  /** Whether others count on, and this one cannot. */
  readonly hasStopped: boolean;
  /** Only once everybody may know it. */
  readonly placement?: number;
}

export interface StageMoment {
  readonly step: ShowEvent;
  /** Since the step began, and as a share of it. */
  readonly seconds: number;
  readonly share: number;
  /** By the number of the figure. */
  readonly actors: readonly ActorMoment[];
  /** Whether there is only light on those who matter. */
  readonly isDark: boolean;
  /** The turf on its way, from 0 to 1, to everybody who gets one. */
  readonly flight?: { readonly share: number; readonly to: readonly number[] };
  /** Whom a tomato hits in this step, and when, in seconds since it began. */
  readonly hits: { readonly figures: readonly number[]; readonly at: number };
  /** Who already has one on them. */
  readonly pelted: readonly number[];
  /** From 0, close to those the step is about, to 1, everybody. */
  readonly overview: number;
  /** How much of the picture, from the left, belongs to something else. */
  readonly cover?: number;
}

type Board = Pick<BoardView, "figures" | "turfs" | "awards">;

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/** How much of the time between two beats is over. */
function shareOf(share: number, from: number, until: number): number {
  return clamp((share - from) / (until - from));
}

function smooth(share: number): number {
  return share * share * (3 - 2 * share);
}

/** Fast at first, so that the last few steps are the exciting ones. */
function slowDown(share: number): number {
  return 1 - (1 - share) ** 1.7;
}

/** How far everybody has come who counts as fast as all the others. */
export function countUntil(most: number, share: number): number {
  const { from, until } = beats.race;
  const progress = shareOf(share, from, until);
  // Rounded, or nothing at all would happen for long if it is only about one.
  return Math.round(most * slowDown(progress));
}

/** At which share of the step `count` is reached, for whoever listens. */
export function shareWhenCounted(most: number, count: number): number {
  const { from, until } = beats.race;
  const progress = 1 - (1 - clamp((count - 0.5) / most)) ** (1 / 1.7);
  return from + progress * (until - from);
}

/** When the crates of a step land, as shares of it. */
interface Landing {
  readonly firstCrateAt: number;
  readonly lastCrateAt: number;
}

/** How many crates of `most` have landed by now. */
export function countLanded(
  most: number,
  share: number,
  { firstCrateAt, lastCrateAt }: Landing,
): number {
  if (share < firstCrateAt || most === 0) return 0;
  const step = most > 1 ? (lastCrateAt - firstCrateAt) / (most - 1) : 1;
  return Math.min(most, 1 + Math.floor((share - firstCrateAt) / step + 1e-9));
}

function countGifts(awards: readonly AwardView[], figure: number): number {
  return awards.filter(({ figures }) => figures.includes(figure)).length;
}

/**
 * Who stands where, the most turfs on the left. Whoever has as many as somebody
 * else stays behind them: what decides between them comes later.
 */
export function arrangeLine(
  bought: readonly number[],
  awards: readonly AwardView[],
): number[] {
  let line = [...bought.keys()];
  for (let given = 0; given <= awards.length; given++) {
    const soFar = awards.slice(0, given);
    const worthOf = (figure: number) =>
      (bought[figure] ?? 0) + countGifts(soFar, figure);
    line = line.toSorted((one, other) => worthOf(other) - worthOf(one));
  }
  return line;
}

/**
 * What everybody sees at this moment. Nothing in it says more than what the
 * show has told so far.
 * @param elapsedMs Since the step began.
 * @param isCalm Whether nothing glides or flies.
 */
export function readStage(
  { figures, turfs, awards = [] }: Board,
  {
    step,
    lengthMs,
    revealed,
    counts,
  }: Pick<ShowView, "step" | "lengthMs" | "revealed" | "counts">,
  elapsedMs: number,
  isCalm = false,
): StageMoment {
  const share = clamp(elapsedMs / lengthMs);
  const bought = figures.map((_, figure) => countTurfs(turfs, figure));
  const isGiving = step.type === "AWARD_GIVEN";
  const before = isGiving ? awards.slice(0, -1) : awards;
  const { leavesAt, landsAt, movesFrom, movesUntil } = beats.gift;
  const hasLanded = isGiving && share >= landsAt;
  const [oldLine, newLine] = [
    arrangeLine(bought, before),
    arrangeLine(bought, awards),
  ];
  const isReckoning = reckoningTypes.has(step.type);
  const { darkAt } = beats.reckoning;
  const [leaves, arrives] = isReckoning
    ? [darkAt, beats.reckoning.movesUntil]
    : [movesFrom, movesUntil];
  const isOnTheWay = isGiving || step.type === "RECKONING_STARTED";
  const moved = !isOnTheWay
    ? 1
    : isCalm
      ? Number(share >= leaves)
      : smooth(shareOf(share, leaves, arrives));
  const totals = figures.map(
    (_, figure) =>
      (bought[figure] ?? 0) + countGifts(hasLanded ? awards : before, figure),
  );
  const countCrates = createCrateCounter(step, share, totals, revealed);
  const isPlaceKnown =
    step.type !== "PLACE_REVEALED" || share >= beats.place.litAt;
  const known = isPlaceKnown ? revealed : revealed.slice(0, -1);

  const hits = findHits(step, revealed, lengthMs / 1000);
  const hop = (share - landsAt) / hopShare;
  const actors = figures.map((_, figure): ActorMoment => {
    // The order would give away the places, so nobody keeps theirs.
    const [from, to] = [
      oldLine.indexOf(figure),
      isReckoning ? figure : newLine.indexOf(figure),
    ];
    const crateCount = countCrates(figure);
    // If the gifts came last, everybody could tell whose stack is complete.
    const total = totals[figure] ?? 0;
    const own = bought[figure] ?? 0;
    const boughtCount = isReckoning
      ? Math.max(0, crateCount - (total - own))
      : Math.min(crateCount, own);
    const place = known.find((one) => one.figures.includes(figure));
    return {
      slot: from + (to - from) * moved,
      detour: Math.sign(from - to) * Math.sin(Math.PI * moved),
      boughtCount,
      giftCount: crateCount - boughtCount,
      mood: findMood(step, share, figure, hits, place?.placement),
      ...(isGiving &&
        !isCalm &&
        Math.abs(hop) < 1 &&
        step.figures.includes(figure) && { hop }),
      isLit: isLitAt(step, share, figure),
      ...findCount(step, share, counts, figure),
      ...(place && { placement: place.placement }),
    };
  });
  const isFlying = isGiving && !isCalm && share >= leavesAt && !hasLanded;
  return {
    step,
    seconds: elapsedMs / 1000,
    share,
    actors,
    isDark:
      step.type === "PLACE_REVEALED" ||
      step.type === "DECIDER_STARTED" ||
      (step.type === "RECKONING_STARTED" && share >= darkAt),
    ...(isFlying && {
      flight: {
        share: shareOf(share, leavesAt, landsAt),
        to: step.figures,
      },
    }),
    hits,
    pelted: revealed
      .flatMap(({ figures }) => figures)
      .filter(
        (figure) =>
          !hits.figures.includes(figure) &&
          !(step.type === "WINNER_REVEALED" && step.figures.includes(figure)),
      ),
    overview: findOverview(step, share, isCalm),
  };
}

/** Whoever has won keeps the number until the turf arrives, to compare it. */
function findCount(
  step: ShowEvent,
  share: number,
  counts: readonly number[] | undefined,
  figure: number,
): Pick<ActorMoment, "count" | "hasStopped"> {
  const isOver = step.type === "AWARD_GIVEN" && share >= beats.gift.landsAt;
  if (!counts || isOver) return { hasStopped: false };
  const goal = counts[figure] ?? 0;
  const most = Math.max(...counts);
  const reached =
    step.type === "AWARD_COUNTED" ? countUntil(most, share) : most;
  return { count: Math.min(goal, reached), hasStopped: reached > goal };
}

function isLitAt(step: ShowEvent, share: number, figure: number): boolean {
  switch (step.type) {
    case "PLACE_REVEALED":
      return share >= beats.place.litAt && step.figures.includes(figure);
    case "DECIDER_STARTED":
      return step.figures.includes(figure);
    case "RECKONING_STARTED":
      return share < beats.reckoning.darkAt;
    default:
      return true;
  }
}

/** Whoever is not the winner gets what they deserve, as soon as it is known. */
function findHits(
  step: ShowEvent,
  revealed: ShowView["revealed"],
  seconds: number,
): StageMoment["hits"] {
  if (step.type === "PLACE_REVEALED") {
    return { figures: step.figures, at: beats.place.hitAt * seconds };
  }
  // Two winners are only named after everybody else has got theirs.
  const isAlone = step.type === "WINNER_REVEALED" && step.figures.length === 1;
  const second = isAlone
    ? revealed.find(({ placement }) => placement === 2)
    : undefined;
  return { figures: second?.figures ?? [], at: beats.winner.hitAt * seconds };
}

/** From here on, everything is counted once more. */
const reckoningTypes: ReadonlySet<ShowEvent["type"]> = new Set([
  "RECKONING_STARTED",
  "PLACE_REVEALED",
  "DECIDER_STARTED",
  "WINNER_REVEALED",
]);

/**
 * How many crates somebody stands on. Once the places are at stake, only as many
 * as everybody may know.
 * @param totals By the number of the figure.
 */
function createCrateCounter(
  step: ShowEvent,
  share: number,
  totals: readonly number[],
  revealed: ShowView["revealed"],
): (figure: number) => number {
  const totalOf = (figure: number) => totals[figure] ?? 0;
  switch (step.type) {
    case "SHOW_STARTED": {
      const landed = countLanded(Math.max(...totals), share, beats.start);
      return (figure) => Math.min(landed, totalOf(figure));
    }
    case "RECKONING_STARTED":
      return share < beats.reckoning.darkAt ? totalOf : () => 0;
    case "PLACE_REVEALED":
    case "DECIDER_STARTED": {
      const known = new Set(revealed.flatMap(({ figures }) => figures));
      const goals = step.figures.map(totalOf);
      // Those who are left all look alike, until one of them gets more.
      const isOpen = step.type === "DECIDER_STARTED";
      const most = isOpen ? Math.min(...goals) : Math.max(...goals);
      const times = isOpen ? beats.decider : beats.place;
      const landed = countLanded(most, share, times);
      return (figure) => {
        if (step.figures.includes(figure)) {
          return Math.min(landed, totalOf(figure));
        }
        return known.has(figure) ? totalOf(figure) : 0;
      };
    }
    case "WINNER_REVEALED": {
      const { firstCrateAt, lastCrateAt } = beats.winner;
      const others = totals.filter(
        (_, figure) => !step.figures.includes(figure),
      );
      const [best, second] = [Math.max(...totals), Math.max(0, ...others)];
      const more = countLanded(best - second, share, {
        firstCrateAt,
        lastCrateAt,
      });
      return (figure) => Math.min(second + more, totalOf(figure));
    }
    default:
      return totalOf;
  }
}

function findMood(
  step: ShowEvent,
  share: number,
  figure: number,
  hits: StageMoment["hits"],
  placement: number | undefined,
): StageMood {
  const isHit = hits.figures.includes(figure);
  switch (step.type) {
    case "AWARD_GIVEN":
      return step.figures.includes(figure) ? "CHEER" : "STAND";
    case "PLACE_REVEALED":
      if (isHit) return share >= beats.place.hitAt ? "PELTED" : "STAND";
      break;
    case "WINNER_REVEALED":
      if (step.figures.includes(figure)) return "TRIUMPH";
      if (isHit) return share >= beats.winner.hitAt ? "PELTED" : "STAND";
  }
  return placement === undefined ? "STAND" : "SULK";
}

function findOverview(step: ShowEvent, share: number, isCalm: boolean): number {
  if (isCalm) return 1;
  if (step.type === "DECIDER_STARTED") return 1 - 0.3 * smooth(share);
  if (step.type !== "WINNER_REVEALED") return 1;
  const { risesFrom, risesUntil } = beats.winner;
  return smooth(shareOf(share, risesFrom, risesUntil));
}
