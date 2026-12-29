import { MathUtils, Vector3 } from "three";
import type { BoardEvent } from "../../../shared/board.ts";
import { district } from "../../../shared/map.ts";
import { type Stage, standingPlaceOn } from "../district-scene.ts";
import { padHeight } from "../district/pads.ts";
import type { Action } from "../figures/animation.ts";
import type { Figure } from "../figures/figure.ts";
import { hop, hopSecondsBetween } from "../figures/hop.ts";
import { Cart } from "./cart.ts";
import type { CloseUp } from "./close-up.ts";
import type { Cue, Director } from "./director.ts";
import type { Look } from "./looks.ts";
import {
  alone,
  arrangeDice,
  arrangeFigures,
  type Offset,
} from "./placement.ts";
import { judge, reactionMsOf, throwPlans, type Verdict } from "./throws.ts";
import { grabMs, trapTimes } from "./timing.ts";
import { Trap } from "./trap.ts";

/** How fast somebody makes room for others, in meters per second. */
const shuffleSpeed = 2.6;
/** Walking to the side, they still show half of their face. */
const sideTurn = 0.8;
/** What is left of that when they stand */
const restShare = 0.45;
const usualHeading = 0.1125;

/** A swap throws both high enough to see it from far away. */
const lowestSwapPeak = 2.4;
const swapPeakPerMeter = 0.13;
const highestSwapPeak = 7;

/** Until then, the Baron turns his back on the dice, by this angle. */
const lookBackMs = 980;
const backTurn = 1.75;

/**
 * Close up, both stand next to the flag and look at each other, but never turn
 * their back on the audience.
 */
const meeting = { x: 1.02, z: 0.5, turn: 0.7 };
/** Whoever takes something first reaches for it, and then is happy. */
const reachMs = 1150;

type RollEvent = Extract<BoardEvent, { type: "ROLLED" }>;
type MovingEvent = Extract<
  BoardEvent,
  { type: "STEPPED" | "SWAPPED" | "TRAPPED" | "CART_RIDDEN" }
>;

/**
 * In the end, everybody stands in the street in front of the market. Every other
 * one stands further back, so that even six fit into a narrow picture.
 */
const lineUp = { x: -4.4, front: 6.5, back: 5.8, distance: 1.45 };
const middleOfLineUp = new Vector3(lineUp.x, padHeight, lineUp.front);

/** What the show remembers about one figure. */
class Actor {
  readonly figure: Figure;
  /** Where it stands compared to the middle of its pad. Changes step by step. */
  readonly offset = new Vector3();
  readonly from = new Vector3();
  readonly to = new Vector3();
  heading = usualHeading;
  cue: Cue | undefined;
  /** Of the hop, because that has its own pace. */
  hopSeconds = 0;
  /** The last throw, and how far it is */
  roll: Cue | undefined;
  rollSeconds = 0;

  constructor(figure: Figure) {
    this.figure = figure;
  }
}

/**
 * Like actors on a stage, figures never turn their back on the audience. North
 * of a figure is the back of the stage.
 */
function headingTowards(from: Vector3, to: Vector3): number {
  const [x, z] = [to.x - from.x, to.z - from.z];
  if (Math.abs(x) > 0.5) return Math.sign(x) * sideTurn;
  return z < 0 ? 0.35 : 0;
}

/** Moves the figures according to the director. */
export class Gang {
  readonly #actors: readonly Actor[];
  readonly #trap: Trap;
  readonly #cart: Cart;
  readonly #places = new Map<number, Vector3>();
  readonly #wanted = new Vector3();
  readonly #focus = new Vector3();
  /** The pads and the turn for which `#offsets` was worked out */
  #pads: readonly number[] = [];
  #turn: number | undefined;
  #offsets: readonly Offset[] = [];
  readonly #looks: readonly Look[];
  /** Whether everybody has come together, which happens in the end. */
  #isLinedUp = false;
  /** Only after the awards, by the number of the figure. */
  #placements: readonly number[] | undefined;
  /** Who stands where in the line */
  #ranks: readonly number[] = [];

  readonly #own: number;
  #closeUp: CloseUp | undefined;

  /** @param own The figure of whoever looks at this page */
  constructor(scene: Stage, looks: readonly Look[], trap: Trap, own: number) {
    this.#own = own;
    this.#actors = scene
      .gather(looks.map(({ name }) => name))
      .map((figure) => new Actor(figure));
    this.#looks = looks;
    this.#trap = trap;
    this.#cart = new Cart(scene);
  }

  /** Puts everybody where they belong, without a way there. */
  jumpTo(pads: readonly number[]): void {
    this.#arrange(pads);
    this.#actors.forEach((actor, figure) => {
      const offset = this.#offsets[figure];
      if (offset) actor.offset.copy(offset);
      actor.heading = usualHeading;
      actor.figure.place(this.#standOn(pads[figure] ?? 0, actor), usualHeading);
      actor.figure.perform("STAND");
    });
  }

  /**
   * Everybody comes together, and it shows who has won.
   * @param placements Missing as long as awards are still handed out.
   */
  lineUp(placements?: readonly number[]): void {
    this.#placements = placements;
    // Whoever already stands there stays in place.
    if (this.#isLinedUp) return;
    this.#isLinedUp = true;
    if (!placements) {
      this.#ranks = [...this.#actors.keys()];
      return;
    }
    this.#ranks = [...placements.keys()].sort(
      (one, other) => (placements[one] ?? 0) - (placements[other] ?? 0),
    );
  }

  /**
   * @param closeUp Who has to be seen face to face, while the others are away
   * @returns whether anybody looks different than before.
   */
  advance(
    director: Director,
    seconds: number,
    isCalm: boolean,
    closeUp?: CloseUp,
  ): boolean {
    const hasCut = this.#cutTo(closeUp, director.pads);
    const { pads } = director;
    const turn = director.turn?.figure;
    const isOther = (pad: number, figure: number) => pad !== this.#pads[figure];
    if (turn !== this.#turn || pads.some(isOther)) this.#arrange(pads, turn);
    let isTrapped = false;
    let isCarted = false;
    let hasChanged = hasCut;
    for (const [figure, actor] of this.#actors.entries()) {
      // Without any movement, somebody simply is on the next pad.
      const isStill = isCalm || this.#isLinedUp;
      const isMeeting = closeUp && isPartOf(closeUp, figure);
      const cue = isStill || isMeeting ? undefined : findMove(director, figure);
      const isNew = cue !== actor.cue;
      actor.cue = cue;
      let elapsed = seconds;
      if (this.#isLinedUp) {
        this.#standInLine(figure, actor);
        actor.figure.perform(this.#moodInLine(director, figure));
      } else if (isMeeting) {
        actor.figure.speed = 0;
        const ageMs = director.ageOf(closeUp.cue);
        actor.figure.perform(findPart(closeUp, figure, ageMs));
      } else if (cue) {
        const { event } = cue;
        const progress = director.progressOf(cue);
        const [from, to] = waysOf(event, figure);
        this.#shuffle(figure, actor, seconds);
        if (isNew) actor.from.copy(this.#standOn(from, actor));
        actor.to.copy(this.#standOn(to, actor));
        if (event.type === "STEPPED") {
          elapsed = this.#hop(actor, progress, isNew);
        } else if (event.type === "SWAPPED") {
          this.#fly(actor, progress, event.figure === figure);
        } else if (event.type === "CART_RIDDEN") {
          isCarted = true;
          this.#cart.carry(actor.figure, progress, event, actor.from, actor.to);
          actor.heading = actor.figure.heading * restShare;
        } else {
          isTrapped = true;
          this.#trap.carry(actor.figure, progress, event, actor.from, actor.to);
        }
      } else {
        elapsed = this.#rest(director, figure, actor, seconds, isCalm);
      }
      if (actor.figure.advance(elapsed, isCalm)) hasChanged = true;
    }
    if (!isTrapped && this.#trap.rest()) hasChanged = true;
    if (!isCarted && this.#cart.rest()) hasChanged = true;
    return hasChanged;
  }

  /**
   * Like in a film: from one picture to the next, everybody is where they have
   * to be. Nobody is seen on the way.
   * @returns whether that has just happened.
   */
  #cutTo(closeUp: CloseUp | undefined, pads: readonly number[]): boolean {
    const before = this.#closeUp;
    if (closeUp?.cue === before?.cue) return false;
    this.#closeUp = closeUp;
    for (const [figure, actor] of this.#actors.entries()) {
      const isPart = closeUp && isPartOf(closeUp, figure);
      actor.figure.object.visible = !closeUp || isPart === true;
      if (closeUp && isPart) {
        const side = figure === closeUp.giver ? -1 : 1;
        const place = this.#wanted.copy(this.#placeOf(closeUp.pad));
        place.x += side * meeting.x;
        place.z += meeting.z;
        actor.figure.place(place, -side * meeting.turn);
      } else if (before && isPartOf(before, figure)) {
        const place = this.#standOn(pads[figure] ?? 0, actor);
        actor.figure.place(place, actor.heading);
      }
    }
    return true;
  }

  /** Whoever was away for a close-up is there again for the next show. */
  leave(): void {
    for (const { figure } of this.#actors) figure.object.visible = true;
  }

  /** Close up, there is room next to the figures for what it is about. */
  findSideOf(figure: number): -1 | 1 | undefined {
    if (!this.#closeUp || !isPartOf(this.#closeUp, figure)) return undefined;
    return figure === this.#closeUp.giver ? -1 : 1;
  }

  /** What the camera has to show if this figure matters. */
  focusOf(director: Director, figure: number): Vector3 {
    if (this.#isLinedUp) return middleOfLineUp;
    const actor = this.#actors[figure];
    if (!actor) return middleOfLineUp;
    const { cue } = actor;
    if (cue?.event.type !== "TRAPPED") return actor.figure.position;
    // The camera stays at the pad and does not run after the forklift.
    const isGone = director.progressOf(cue) >= trapTimes.turn;
    return this.#focus.copy(isGone ? actor.to : actor.from);
  }

  /** Where the feet are, unless the figure is not to be seen. */
  positionOf(figure: number): Vector3 | undefined {
    const isAway = this.#closeUp && !isPartOf(this.#closeUp, figure);
    return isAway ? undefined : this.#actors[figure]?.figure.position;
  }

  /** The pad a figure stands on, if it does not stand anywhere else. */
  findPadBelow(figure: number): number | undefined {
    const actor = this.#actors[figure];
    if (!actor) return undefined;
    // Whoever shares a pad stands next to its middle on purpose.
    const place = this.#wanted.copy(actor.figure.position).sub(actor.offset);
    const pad = district.findIndex(
      ({ x, y, z }) =>
        Math.hypot(place.x - x, place.y - y - padHeight, place.z - z) < 0.01,
    );
    return pad < 0 ? undefined : pad;
  }

  figureOf(figure: number): Figure | undefined {
    return this.#actors[figure]?.figure;
  }

  /** Where the dice of this figure lie, compared to the ground of its pad */
  findPlacesForDice(figure: number, count: number): Offset[] {
    const pad = this.#pads[figure] ?? 0;
    const isAlone = this.#pads.every(
      (other, index) => index === figure || other !== pad,
    );
    return arrangeDice(pad, this.#offsets[figure] ?? alone, isAlone, count);
  }

  #arrange(pads: readonly number[], turn?: number): void {
    this.#pads = [...pads];
    this.#turn = turn;
    this.#offsets = arrangeFigures(pads, this.#looks, {
      turn,
      own: this.#own,
    });
  }

  /** The place itself never changes, so it is only looked up once. */
  #placeOf(pad: number): Vector3 {
    const known = this.#places.get(pad);
    if (known) return known;
    const place = standingPlaceOn(pad);
    this.#places.set(pad, place);
    return place;
  }

  #standOn(pad: number, { offset }: Actor): Vector3 {
    return this.#wanted.copy(this.#placeOf(pad)).add(offset);
  }

  /** @returns how fast it walks to where it leaves room for the others. */
  #shuffle(figure: number, actor: Actor, seconds: number): number {
    const goal = this.#offsets[figure];
    if (!goal) return 0;
    const { offset } = actor;
    const wanted = this.#wanted.copy(goal);
    const distance = wanted.distanceTo(offset);
    if (distance === 0) return 0;
    const step = shuffleSpeed * seconds;
    if (step >= distance) offset.copy(wanted);
    else offset.lerp(wanted, step / distance);
    return Math.min(shuffleSpeed, distance / seconds);
  }

  #hop(actor: Actor, progress: number, isNew: boolean): number {
    const { figure, from, to } = actor;
    const seconds = progress * hopSecondsBetween(from, to);
    const elapsed = seconds - (isNew ? 0 : actor.hopSeconds);
    actor.hopSeconds = seconds;
    hop(figure, from, to, seconds);
    figure.heading = headingTowards(from, to);
    actor.heading = figure.heading * restShare;
    // The server walks faster than the hop was made for, so all of it hurries.
    return Math.max(0, elapsed);
  }

  #fly(actor: Actor, progress: number, isWanted: boolean): void {
    const { figure, from, to } = actor;
    const distance = from.distanceTo(to);
    const peak = Math.min(
      highestSwapPeak,
      lowestSwapPeak + distance * swapPeakPerMeter,
    );
    figure.position.lerpVectors(from, to, MathUtils.smoothstep(progress, 0, 1));
    figure.position.y += 4 * peak * progress * (1 - progress);
    figure.heading = headingTowards(from, to);
    actor.heading = figure.heading * restShare;
    // Only one of them wanted to go.
    figure.perform(isWanted ? "CHEER" : "FALL");
  }

  /** @returns how much time passes for the figure. */
  #rest(
    director: Director,
    figure: number,
    actor: Actor,
    seconds: number,
    isCalm: boolean,
  ): number {
    const { position } = actor.figure;
    const before = actor.from.copy(actor.offset);
    const speed = this.#shuffle(figure, actor, isCalm ? Infinity : seconds);
    position.copy(this.#standOn(director.pads[figure] ?? 0, actor));
    if (speed > 0) {
      const goal = actor.to.copy(this.#offsets[figure] ?? alone);
      actor.figure.heading = headingTowards(before, goal);
      actor.figure.speed = speed;
      actor.figure.perform("WALK");
      return seconds;
    }
    actor.figure.heading = actor.heading;
    actor.figure.speed = 0;
    const roll = isCalm ? undefined : findRoll(director.running, figure);
    const elapsed = roll && this.#roll(figure, actor, roll, director);
    if (elapsed !== undefined) return elapsed;
    actor.figure.perform(moodOf(director.running, figure));
    return seconds;
  }

  /** @returns how much time passes for it, unless it is over. */
  #roll(
    figure: number,
    actor: Actor,
    cue: Cue<RollEvent>,
    director: Director,
  ): number | undefined {
    const { name } = this.#looks[figure] ?? {};
    const age = director.ageOf(cue);
    const { length } = cue.event.dice;
    if (!name || age >= reactionMsOf(throwPlans[name], length)) return;
    // The dice follow the show, which may be in a hurry, and so does the figure.
    const seconds = age / 1000;
    const before = actor.roll === cue ? actor.rollSeconds : 0;
    actor.roll = cue;
    actor.rollSeconds = seconds;
    actor.figure.perform("ROLL", before);
    // Only one of them does not even look.
    if (name === "BARON" && age < lookBackMs) {
      actor.figure.heading += backTurn;
    }
    return Math.max(0, seconds - before);
  }

  #standInLine(figure: number, actor: Actor): void {
    const place = this.#ranks.indexOf(figure);
    const middle = (this.#ranks.length - 1) / 2;
    const { position } = actor.figure;
    const x = lineUp.x + (place - middle) * lineUp.distance;
    const z = place % 2 ? lineUp.back : lineUp.front;
    if (position.x !== x || position.z !== z) {
      actor.figure.place(this.#wanted.set(x, 0, z), usualHeading);
    }
    actor.figure.speed = 0;
  }

  #moodInLine(
    { running }: Director,
    figure: number,
  ): "CHEER" | "SULK" | "STAND" {
    if (!this.#placements) {
      const hasAward = running.some(
        ({ event }) =>
          event.type === "AWARD_GIVEN" && event.figures.includes(figure),
      );
      return hasAward ? "CHEER" : "STAND";
    }
    const placement = this.#placements[figure] ?? 1;
    if (placement === 1) return "CHEER";
    const isLast = placement === Math.max(...this.#placements);
    return isLast ? "SULK" : "STAND";
  }
}

function isPartOf({ giver, taker }: CloseUp, figure: number): boolean {
  return figure === giver || figure === taker;
}

/** What somebody does while one of them loses what the other gets. */
export function findPart(
  { giver }: Pick<CloseUp, "giver">,
  figure: number,
  ageMs: number,
): Action {
  if (figure === giver) return ageMs < grabMs ? "STAND" : "SULK";
  return ageMs < reachMs ? "REACH" : "CHEER";
}

/** What brings the figure to another pad right now. */
function findMove(
  director: Director,
  figure: number,
): Cue<MovingEvent> | undefined {
  let found: Cue<MovingEvent> | undefined;
  for (const cue of director.running) {
    if (isMoveOf(cue, figure)) found = cue;
  }
  return found;
}

function isMoveOf(cue: Cue, figure: number): cue is Cue<MovingEvent> {
  const { event } = cue;
  switch (event.type) {
    case "STEPPED":
    case "TRAPPED":
    case "CART_RIDDEN":
      return event.figure === figure;
    case "SWAPPED":
      return event.figure === figure || event.other === figure;
    default:
      return false;
  }
}

function waysOf(event: MovingEvent, figure: number): [number, number] {
  const isMovedAway = event.type === "SWAPPED" && event.other === figure;
  return isMovedAway ? [event.to, event.from] : [event.from, event.to];
}

/** The throw of this figure, as long as it has not chosen a die yet. */
export function findRoll(
  running: readonly Cue[],
  figure?: number,
): Cue<RollEvent> | undefined {
  const isPicked = running.some(({ event }) => event.type === "PICKED");
  if (isPicked) return undefined;
  return running.findLast(
    (cue): cue is Cue<RollEvent> =>
      cue.event.type === "ROLLED" &&
      (figure === undefined || cue.event.figure === figure),
  );
}

const reactions = {
  HIGH: "CHEER",
  LOW: "SULK",
  DOUBLE: "DOUBLE_TAKE",
  FAIR: "STAND",
} as const satisfies Record<Verdict, Action>;

/** How somebody takes the news who does not move. */
export function moodOf(
  running: readonly Cue[],
  figure: number,
): "STAND" | "CHEER" | "SULK" | "SHOVE" | "DOUBLE_TAKE" {
  let mood: ReturnType<typeof moodOf> = "STAND";
  for (const { event } of running) {
    switch (event.type) {
      case "ROLLED":
        if (event.figure === figure) mood = reactions[judge(event.dice)];
        break;
      case "PICKED":
        // Away with the others.
        if (event.figure === figure) mood = "SHOVE";
        break;
      case "CASH_FOUND":
      case "TURF_CLAIMED":
      case "TURF_EXTENDED":
        if (event.figure === figure) mood = "CHEER";
        break;
      case "ITEM_BOUGHT":
      case "TURF_LOCKED":
        if (event.figure === figure) mood = "CHEER";
        break;
      case "CROWBAR_USED":
        if (event.figure === figure) mood = "SHOVE";
        break;
      case "GLUE_SPILLED":
        if (event.figure === figure) mood = "CHEER";
        if (event.other === figure) mood = "SULK";
        break;
      case "GLUE_FELT":
      case "TURF_BARRED":
        if (event.figure === figure) mood = "SULK";
        break;
      case "TOLL_PAID":
        if (event.owner === figure && event.amount > 0) mood = "CHEER";
        break;
      case "TURF_TAKEN_OVER":
        if (event.figure === figure) mood = "CHEER";
        if (event.previousOwner === figure) mood = "SULK";
        break;
      case "STEW_STARTED":
        if (event.figure === figure) mood = "DOUBLE_TAKE";
        break;
      case "TEAMS_DRAWN":
        mood = event.figure === figure ? "CHEER" : "SHOVE";
        break;
      case "STEW_LEFTOVERS":
        if (event.figure === figure) mood = "SULK";
        break;
      case "DUEL_STARTED":
        if (event.challenger === figure) mood = "SHOVE";
        break;
      case "DUEL_WON":
        if (event.winner === figure) mood = "CHEER";
        if (event.loser === figure) mood = "SULK";
        break;
      case "DUEL_DRAWN":
        if ([event.challenger, event.opponent].includes(figure)) mood = "SULK";
        break;
      case "PAID_OUT":
        if (event.figure !== figure) break;
        if (event.placement === 1) mood = "CHEER";
        else if (event.placement === findLastPlacement(running)) mood = "SULK";
        break;
    }
  }
  return mood;
}

function findLastPlacement(running: readonly Cue[]): number {
  let last = 1;
  for (const { event } of running) {
    if (event.type === "PAID_OUT") last = Math.max(last, event.placement);
  }
  return last;
}
