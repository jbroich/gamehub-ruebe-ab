// Wurstspringen: two huge cooks swing a chain of sausages, and everybody stands
// in a row below it and jumps. It gets faster, hesitates at the top, comes back
// the other way, and for a while there are two of them. Nobody is ever out:
// whoever has the fewest bumps in the end wins, and if several do, it goes on.

import {
  createPawn,
  idle,
  type Input,
  movePawns,
  type MovePawns,
  type Pawn,
  round,
  type Skipping,
  type Arena,
  stepsPerSecond,
} from "../movement.ts";
import type { Random } from "../random.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";
import { cosineOfTurns, sineOfTurns } from "./trigonometry.ts";

/** Every number of the rules. Lengths are in meters, times in steps. */
export const sausageRope = {
  /** From one figure to the next one. */
  distance: 1.9,
  /** With six, they stand a bit closer, or nobody would recognize anybody. */
  crowdDistance: 1.72,
  /** From the start signal until the first sausage touches the ground. */
  firstTop: 1 * stepsPerSecond,
  firstFall: 34,
  /**
   * Whoever took off so long before a sweep is above it. So the best moment is
   * eight steps before, and a quarter of a second to both sides is fine.
   */
  leastAir: 2,
  mostAir: 15,
  /** After landing, so that nobody gets over it by hopping all the time. */
  restSteps: 12,
  /** Whoever presses the key a bit too early jumps as soon as possible. */
  patience: 4,
  /** Whoever is swept away flies so long and so high. */
  sweptSteps: 44,
  sweptHeight: 2.7,
  /** So long after a sweep, no other one can hit the same figure. */
  mercySteps: 46,
  /** If nobody is ahead alone after the last swing, so many more follow. */
  mostExtra: 4,
} as const;

/** The sausages come from the back with 1, and from the front with -1. */
export type Side = 1 | -1;

/**
 * One way of a chain, from the ground over the top and down to the ground again.
 * What it does once it is at the top is only told when it gets there, because
 * nobody else knows it earlier, either.
 */
export interface Swing {
  /** The second chain has a 1. */
  readonly chain: 0 | 1;
  /** In this step it leaves the ground, or where it hung until then, */
  readonly from: number;
  /** and in this one it is at the top. */
  readonly topAt: number;
  /** In which direction it left the ground. */
  readonly side: Side;
  /** Where it was before that, if it did not lie on the ground. */
  readonly isFirst?: true;
  readonly fall?: Fall;
  /** The cooks have put it away, so it stays up there. */
  readonly rests?: true;
}

export interface Fall {
  /** The longer after `topAt`, the more people have already jumped. */
  readonly from: number;
  /** In this step it sweeps over the ground. */
  readonly to: number;
  readonly side: Side;
}

/** A swing with everything that is going to happen, for nobody but the server. */
export interface PlannedSwing extends Swing {
  readonly fall?: Fall;
}

/** What pages have to know. Everything else is in the pawns. */
export interface SausageRopeDetails {
  readonly figureCount: number;
  /** The latest ones of both chains. */
  readonly swings: readonly Swing[];
  /** So many sweeps are over, and so many there are at least. */
  readonly sweepCount: number;
  /** In which step the last one of them was. */
  readonly lastSweepAt: number;
  readonly plannedCount: number;
  /** Nobody is ahead alone, so there are more than planned. */
  readonly isExtra?: true;
  readonly isOver?: true;
}

export interface RowPlan {
  readonly distance: number;
  /** The middle of whoever stands on the right. */
  readonly halfWidth: number;
}

export function planRow(figureCount: number): RowPlan {
  const { distance: usual, crowdDistance } = sausageRope;
  const distance = figureCount > 4 ? crowdDistance : usual;
  return { distance, halfWidth: round((distance * (figureCount - 1)) / 2) };
}

/** Where a chain is, seen from the side. */
export interface ChainPlace {
  /** From -1 at the back to 1 in front. */
  readonly depth: number;
  /** From -1 on the ground to 1 at the top. */
  readonly height: number;
  /** Below 1 as long as the cooks only hold it up, and nobody swings it. */
  readonly bulge: number;
  /** Whether it hangs at the top, and everybody holds their breath. */
  readonly isWaiting: boolean;
}

/** Nothing swings evenly: at the top it is slow, and on the ground it is fast. */
function easeOut(share: number): number {
  return share * (1.35 - 0.35 * share);
}

export function findChainPlace(swing: Swing, step: number): ChainPlace {
  const { from, topAt, side, fall, isFirst, rests } = swing;
  if (fall && step > fall.from) {
    const left = Math.max(0, (fall.to - step) / (fall.to - fall.from));
    const turns = easeOut(left) / 2;
    return {
      depth: -fall.side * sineOfTurns(turns),
      height: -cosineOfTurns(turns),
      bulge: 1,
      isWaiting: false,
    };
  }
  const share = Math.min(1, Math.max(0, (step - from) / (topAt - from)));
  if (isFirst) {
    return { depth: 0, height: 1, bulge: share, isWaiting: share === 1 };
  }
  if (share === 1) {
    const bulge = rests ? Math.max(0, 1 - (step - topAt) / 20) : 1;
    return { depth: 0, height: 1, bulge, isWaiting: true };
  }
  const turns = easeOut(share) / 2;
  return {
    depth: side * sineOfTurns(turns),
    height: -cosineOfTurns(turns),
    bulge: 1,
    isWaiting: false,
  };
}

/** What a chain does in a step, as far as anybody can know it. */
export function findSwing(
  { swings }: SausageRopeDetails,
  chain: 0 | 1,
  step: number,
): Swing | undefined {
  return swings.findLast(
    (swing) => swing.chain === chain && swing.from <= step,
  );
}

/** How high somebody is so many steps after taking off, see `movement.ts`. */
export function findJumpHeight(age: number): number {
  return age <= 0 ? 0 : Math.max(0, 0.3 * age - (age * (age + 1)) / 60);
}

/** The same for whoever was swept away. */
export function findSweptHeight(age: number): number {
  const share = age / sausageRope.sweptSteps;
  if (share <= 0 || share >= 1) return 0;
  return round(4 * sausageRope.sweptHeight * share * (1 - share));
}

const fresh: Skipping = { bumps: 0, judgedAt: 0 };

export function readSkipping({ skipping = fresh }: Pawn): Skipping {
  return skipping;
}

/** Longer than any page is ahead of the server. */
const rememberedSteps = 60;

/** The row, and what the cooks have done so far. */
export class Row {
  /** Whatever the server says from now on, this is what counts. */
  details: SausageRopeDetails;
  /**
   * So many steps, the chains on a page are behind its own figure, because they
   * are shown together with everybody else. The server gets that with every key.
   */
  lag = 0;
  readonly #floor: Arena;
  /** The position of the own pawn on a page. */
  own = -1;
  /** What was to be seen in which step, for whoever has not said so. */
  readonly #seen = new Map<number, number>();
  /** The same for when the key went down that is still down in a step. */
  readonly #pressed = new Map<number, number>();

  constructor(details: SausageRopeDetails) {
    this.details = details;
    const { halfWidth } = planRow(details.figureCount);
    this.#floor = { halfWidth: halfWidth + 1, halfDepth: 1, edge: "WALL" };
  }

  /**
   * Everybody is judged by what was on their own screen: when the key went down,
   * compared to when the chain was on the ground there. So nobody needs a fast
   * connection, and a sweep hits everybody in the moment in which they see it.
   */
  readonly move: MovePawns = (pawns, inputs, step) => {
    const usual = this.#recallSeen(step);
    const ownPress = this.#recallPress(step, inputs[this.own]);
    const seen = pawns.map(
      (_, position) => inputs[position]?.seenStep ?? usual,
    );
    const pressed = pawns.map((pawn, position) =>
      press(pawn, inputs[position] ?? idle),
    );
    const wishes = pressed.map((pawn): Input => {
      const jump = canJump(pawn) && (readSkipping(pawn).waitSteps ?? 0) > 0;
      return { ...idle, jump };
    });
    return movePawns(pressed, wishes, this.#floor).map((moved, position) => {
      const before = pressed[position] as Pawn;
      const now = seen[position] ?? step;
      const hasJumped = wishes[position]?.jump === true;
      const isPress = !readSkipping(pawns[position] as Pawn).isKeyDown;
      const isOwnPress = position === this.own && isPress;
      const jumpedAt = isOwnPress ? (ownPress ?? now) : now;
      const jumped = goOn(before, moved, now, hasJumped ? jumpedAt : undefined);
      return this.#judge(jumped, now);
    });
  };

  /**
   * A page repeats the last steps with every news from the server. Meanwhile, the
   * chains may lag behind more or less than before, but that changes nothing
   * about what was on the screen back then.
   */
  #recallSeen(step: number): number {
    const known = this.#seen.get(step);
    if (known !== undefined) return known;
    const seen = Math.max(0, step - this.lag);
    this.#seen.set(step, seen);
    this.#seen.delete(step - rememberedSteps);
    return seen;
  }

  /**
   * If a key reaches the server late, the page hears that nobody has jumped yet,
   * and repeats only what came after that. It still knows when the key really
   * went down, and the server is going to find out, too.
   */
  #recallPress(step: number, input: Input | undefined): number | undefined {
    if (this.own < 0 || !input) return undefined;
    if (!this.#pressed.has(step) && input.jump) {
      const since = this.#pressed.get(step - 1) ?? this.#recallSeen(step);
      this.#pressed.set(step, since);
    }
    this.#pressed.delete(step - rememberedSteps);
    return this.#pressed.get(step);
  }

  /** Whether one of the chains has just swept through below somebody. */
  #judge(pawn: Pawn, seenStep: number): Pawn {
    let judged = pawn;
    const { swings } = this.details;
    const falls = swings.flatMap(({ fall }) => fall ?? []);
    for (const { to } of falls.toSorted((one, other) => one.to - other.to)) {
      const skipping = readSkipping(judged);
      if (to > seenStep || to <= skipping.judgedAt) continue;
      const { tookOffAt, sweptAt } = skipping;
      const { leastAir, mostAir, mercySteps } = sausageRope;
      const air = to - (tookOffAt ?? -Infinity);
      const isAbove = air >= leastAir && air <= mostAir;
      const isSpared = sweptAt !== undefined && to <= sweptAt + mercySteps;
      const next = { ...skipping, judgedAt: to };
      judged =
        isAbove || isSpared
          ? { ...judged, skipping: next }
          : sweep(judged, next, to, seenStep);
    }
    return judged;
  }
}

/** Every jump needs a new press, and one that is a bit too early waits. */
function press(pawn: Pawn, { jump, missed = [] }: Input): Pawn {
  const { isKeyDown, waitSteps = 0, ...skipping } = readSkipping(pawn);
  const isNew = jump && (!isKeyDown || missed.some((input) => !input.jump));
  // Whoever flies sees the next one coming, and may already get ready for it.
  const patience = sausageRope.patience * (pawn.staggerSteps > 0 ? 2 : 1);
  const left = isNew ? patience : waitSteps - 1;
  return {
    ...pawn,
    skipping: {
      ...skipping,
      ...(jump && { isKeyDown: true }),
      ...(left > 0 && { waitSteps: left }),
    },
  };
}

function canJump(pawn: Pawn): boolean {
  const isLying = pawn.staggerSteps > 0;
  return pawn.y === 0 && !isLying && pawn.jumpRestSteps === undefined;
}

/** Everything that `movePawns` does not know about. */
function goOn(
  before: Pawn,
  moved: Pawn,
  seenStep: number,
  /** What was to be seen when the key went down, if that made them jump. */
  jumpedAt: number | undefined,
): Pawn {
  const { sweptAt, waitSteps, ...skipping } = readSkipping(before);
  // Somebody who has just been swept away flies as long as it takes.
  if (sweptAt !== undefined && before.staggerSteps > 0) {
    // Whoever was already in the air does not fall back to the ground first.
    const y = Math.max(
      findSweptHeight(seenStep - sweptAt),
      seenStep - sweptAt < 8 ? round(before.y - 0.1) : 0,
    );
    const isFlying = seenStep < sweptAt + sausageRope.sweptSteps;
    return {
      ...moved,
      y: isFlying ? y : 0,
      velocityY: isFlying ? round((y - before.y) * stepsPerSecond) || 0.001 : 0,
      staggerSteps: isFlying ? 2 : 0,
      skipping: { ...skipping, sweptAt, ...(waitSteps && { waitSteps }) },
    };
  }
  const hasLanded = before.y > 0 && moved.y === 0;
  const rest = hasLanded
    ? sausageRope.restSteps
    : (before.jumpRestSteps ?? 0) - 1;
  return {
    ...moved,
    ...(rest > 0 && { jumpRestSteps: rest }),
    skipping: {
      ...skipping,
      ...(sweptAt !== undefined && { sweptAt }),
      ...(waitSteps && jumpedAt === undefined && { waitSteps }),
      ...(jumpedAt !== undefined && { tookOffAt: round(jumpedAt) }),
    },
  };
}

function sweep(
  pawn: Pawn,
  { bumps, judgedAt, isKeyDown }: Skipping,
  sweptAt: number,
  seenStep: number,
): Pawn {
  const { jumpRestSteps, ...rest } = pawn;
  return {
    ...rest,
    y: Math.max(pawn.y, findSweptHeight(seenStep - sweptAt), 0.05),
    velocityY: 1,
    staggerSteps: 2,
    skipping: {
      bumps: bumps + 1,
      judgedAt,
      sweptAt,
      ...(isKeyDown && { isKeyDown }),
    },
  };
}

export function createSausageRopePawns(figureCount: number): Pawn[] {
  const { distance, halfWidth } = planRow(figureCount);
  return Array.from({ length: figureCount }, (_, position) => ({
    ...createPawn(position * distance - halfWidth, 0),
    skipping: fresh,
  }));
}

/** How long the chains need from sweep to sweep. */
const pace = {
  warmUp: [56, 53, 50],
  steady: [48, 45, 43, 42],
  turning: [46, 44, 42],
  /** From one chain to the other. Each of them takes twice as long. */
  double: 38,
  doubleCount: 6,
  /** Until the second one is up there, everybody sees it coming. */
  joinSteps: 34,
  final: [40, 38, 37, 36],
  extra: 36,
} as const;

/** So long the chain hangs at the top if it hesitates, at least and at most. */
const hesitation = [13, 27] as const;
const turnHesitation = [16, 24] as const;

/** Writes down what the cooks are going to do, one sweep after the other. */
class Score {
  readonly swings: PlannedSwing[] = [];
  readonly #random: Random;
  #side: Side;
  /** When the last sweep was. */
  #at: number;

  constructor(random: Random) {
    this.#random = random;
    const { firstTop, firstFall } = sausageRope;
    this.#side = random() < 0.5 ? 1 : -1;
    this.#at = firstTop + firstFall;
    this.swings.push({
      chain: 0,
      from: 0,
      topAt: firstTop,
      side: this.#side,
      isFirst: true,
      fall: { from: firstTop, to: this.#at, side: this.#side },
    });
  }

  #between([least, most]: readonly [number, number]): number {
    return Math.round(least + (most - least) * this.#random());
  }

  add(length: number, trick?: "WAIT" | "TURN"): void {
    const rise = Math.round(length / 2);
    const from = this.#at;
    const topAt = from + rise;
    const side = this.#side;
    const wait =
      trick === "WAIT"
        ? this.#between(hesitation)
        : trick === "TURN"
          ? this.#between(turnHesitation)
          : 0;
    if (trick === "TURN") this.#side = side === 1 ? -1 : 1;
    this.#at = topAt + wait + (length - rise);
    const fall = { from: topAt + wait, to: this.#at, side: this.#side };
    this.swings.push({ chain: 0, from, topAt, side, fall });
  }

  /** @param tricky How many of them are not what they seem to be. */
  addSome(lengths: readonly number[], tricky: number, canTurn: boolean): void {
    const order = lengths
      .map((_, index) => ({ index, key: this.#random() }))
      // The first one of a new pace never cheats.
      .filter(({ index }) => index > 0)
      .toSorted((one, other) => one.key - other.key)
      .slice(0, tricky)
      .map(({ index }) => index);
    lengths.forEach((length, index) => {
      if (!order.includes(index)) return this.add(length);
      this.add(length, canTurn && this.#random() < 0.45 ? "TURN" : "WAIT");
    });
  }

  /** The second chain sweeps exactly between two sweeps of the first one. */
  addDouble(): void {
    const { double, doubleCount, joinSteps } = pace;
    const start = this.#at;
    const pairs = doubleCount / 2;
    // Both the same way around, or they would meet in the air.
    const side = this.#side;
    this.swings.push({
      chain: 1,
      from: start - joinSteps,
      topAt: start,
      side,
      isFirst: true,
      fall: { from: start, to: start + double, side },
    });
    for (let pair = 0; pair < pairs; pair++) {
      this.add(2 * double);
      const from = start + double * (2 * pair + 1);
      const topAt = from + double;
      const isLast = pair === pairs - 1;
      this.swings.push({
        chain: 1,
        from,
        topAt,
        side,
        ...(isLast
          ? { rests: true as const }
          : { fall: { from: topAt, to: topAt + double, side } }),
      });
    }
  }

  /** Sorted by when it has to be told. */
  finish(): PlannedSwing[] {
    return this.swings.toSorted((one, other) => one.from - other.from);
  }
}

/** Every game has all of it, but not always in the same order. */
export function planSwings(random: Random): PlannedSwing[] {
  const score = new Score(random);
  for (const length of pace.warmUp) score.add(length);
  score.addSome(pace.steady, 2, false);
  const [first = 46, ...others] = pace.turning;
  const turn = () => {
    score.add(first, "TURN");
    score.addSome(others, 1, false);
  };
  const isTurnFirst = random() < 0.5;
  if (isTurnFirst) turn();
  score.addDouble();
  if (!isTurnFirst) turn();
  score.addSome(pace.final, 2, true);
  return score.finish();
}

const countSweeps = (swings: readonly Swing[]) =>
  swings.filter(({ fall }) => fall).length;

/** The longest that a game can take, a bit more than any plan. */
export const lastStep = 40 * stepsPerSecond;

/** @param plan Only for the example, which has to show everything in no time. */
export function createSausageRopeRules(
  { figureCount, random }: MinigameStart,
  plan: readonly PlannedSwing[] = planSwings(random),
): MinigameRules & {
  readonly row: Row;
  readonly details: SausageRopeDetails;
} {
  const everybody = Array.from({ length: figureCount }, (_, index) => index);
  const planned = [...plan];
  const row = new Row({
    figureCount,
    swings: [],
    sweepCount: 0,
    lastSweepAt: 0,
    plannedCount: countSweeps(plan),
  });
  let bumps = everybody.map(() => 0);
  let extraCount = 0;
  tell(0);

  function change(news: Partial<SausageRopeDetails>): void {
    row.details = { ...row.details, ...news };
  }

  /** Whatever anybody can see by now, and nothing more. */
  function tell(step: number): void {
    const known = planned.filter(({ from }) => from <= step).slice(-6);
    const swings = known.map(({ fall, rests, ...swing }): Swing => {
      if (swing.topAt > step) return swing;
      if (fall && fall.from > step) return swing;
      return { ...swing, ...(fall && { fall }), ...(rests && { rests }) };
    });
    const sweeps = planned.flatMap(({ fall }) =>
      fall && fall.to <= step ? [fall.to] : [],
    );
    const sweepCount = sweeps.length;
    const isNews =
      swings.length !== row.details.swings.length ||
      swings.some((swing, index) => {
        const before = row.details.swings[index];
        return (
          before?.from !== swing.from ||
          before.fall !== swing.fall ||
          before.rests !== swing.rests
        );
      });
    if (isNews || sweepCount !== row.details.sweepCount) {
      change({ swings, sweepCount, lastSweepAt: Math.max(0, ...sweeps) });
    }
  }

  const findLeaders = () =>
    everybody.filter((position) => bumps[position] === Math.min(...bumps));

  /** Up it goes once more, and nobody knows yet whether it comes down again. */
  function raise(at: number, side: Side): void {
    const topAt = at + pace.extra / 2;
    planned.push({ chain: 0, from: at, topAt, side });
  }

  /** @returns whether that was the end. */
  function decide(step: number): boolean {
    const last = planned.findLast(({ chain }) => chain === 0);
    if (!last || last.fall || step < last.topAt) return false;
    const isDecided = findLeaders().length === 1;
    if (isDecided || extraCount >= sausageRope.mostExtra) {
      planned[planned.indexOf(last)] = { ...last, rests: true };
      return true;
    }
    extraCount++;
    const wait = random() < 0.6 ? Math.round(6 + 16 * random()) : 0;
    const turns = wait > 0 && random() < 0.5;
    const side = turns ? (-last.side as Side) : last.side;
    const from = step + wait;
    const fall = { from, to: from + pace.extra / 2, side };
    planned[planned.indexOf(last)] = { ...last, fall };
    change({ isExtra: true });
    return false;
  }

  return {
    row,
    pawns: createSausageRopePawns(figureCount),
    get details() {
      return row.details;
    },
    step(pawns, inputs, step) {
      if (row.details.isOver) return row.move(pawns, inputs, step);
      const last = planned.findLast(({ chain }) => chain === 0);
      if (last?.fall?.to === step) raise(step, last.fall.side);
      // Everybody has been judged by then, however slow their connection is.
      const isOver = decide(step);
      tell(step);
      const moved = row.move(pawns, inputs, step);
      bumps = moved.map((pawn) => readSkipping(pawn).bumps);
      if (isOver) change({ isOver: true });
      return moved;
    },
    get isOver() {
      return row.details.isOver === true;
    },
    rank() {
      return [...new Set(bumps)]
        .toSorted((one, other) => one - other)
        .map((count) => everybody.filter((at) => bumps[at] === count));
    },
  };
}
