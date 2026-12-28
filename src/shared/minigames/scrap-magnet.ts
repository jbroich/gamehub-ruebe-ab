// Schrottmagnet: the larger team carries scrap to two presses. The smaller one
// flies a magnet above them. While its current is on, it drags everybody closer
// who carries metal, and whoever gets below it sticks to it, feet first. Without
// current, everything falls down again.
//
// The pawns of the operators ride on the magnet and carry what it is doing in
// their `ride`, so every page can move everybody ahead of the server. What
// happens to the scrap is told as a list of events.

import {
  bodyRadius,
  createPawn,
  idle,
  movePawns,
  round,
  stepsPerSecond,
  type Arena,
  type Input,
  type MovePawns,
  type Pawn,
} from "../movement.ts";
import { createRandom, drawInteger } from "../random.ts";
import { packKeys, unpackKeys } from "../vehicle.ts";
import { EventLog, type GameEvent } from "./event-log.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";
import { countSmallerTeam } from "./teams.ts";
import { Timeline } from "./timeline.ts";

export const scrapKinds = ["GEAR", "PIPE", "CAN", "WHEEL"] as const;
export type ScrapKind = (typeof scrapKinds)[number];

/** Whatever depends on how many there are. Lengths are in meters. */
interface YardPlan {
  readonly halfWidth: number;
  readonly halfDepth: number;
  /** So many pieces are in the yard, wherever they are. */
  readonly scrapCount: number;
  /** So many cubes win the game for the runners. */
  readonly target: number;
  /** The current pulls at everything this close to the middle of the magnet. */
  readonly reach: number;
}

const plans: Readonly<Record<4 | 6, YardPlan>> = {
  4: {
    halfWidth: 6.6,
    halfDepth: 3.3,
    scrapCount: 9,
    target: 14,
    reach: 2.2,
  },
  // Half as much space again, so that nobody loses sight of themselves.
  6: {
    halfWidth: 8,
    halfDepth: 4.1,
    scrapCount: 11,
    target: 18,
    reach: 2.6,
  },
};

/** Every other number of the rules. Times are in steps. */
export const scrapMagnet = {
  /** From the end of the yard to where somebody gets rid of everything. */
  pressDepth: 1.5,
  pressHalfDepth: 1.5,
  /** New scrap lands in the middle, up to this share of the way to the ends. */
  scrapShare: 0.55,
  /** Until there is something new for what has gone into a press. */
  refill: 2 * stepsPerSecond,
  /** From the middle of somebody to a piece. */
  grabDistance: 0.95,
  /**
   * Nobody carries more, and the presses make a cube out of exactly that many.
   * So everybody has to get slow and attractive before it counts.
   */
  fullLoad: 3,
  /** With nothing up to everything, somebody is this fast compared to usual. */
  pace: [1, 0.9, 0.8, 0.7],
  /**
   * In meters per second right below the magnet, with nothing up to everything.
   * Whoever carries a single piece gets away, whoever has three does not.
   */
  pull: [0, 3.4, 4.8, 7.5],
  /** The share of it that is left at the edge of its reach. */
  weakestPull: 0.45,
  /** Whoever gets this close to the middle sticks to it. */
  stickDistance: 0.75,
  /** How high its lower side hangs, and how thick it is. */
  hoverHeight: 2.35,
  plateHeight: 0.42,
  /** In meters per second, and per second squared. It is heavier with current. */
  magnetSpeed: 7.5,
  magnetSpeedWithCurrent: 4,
  magnetAcceleration: 26,
  /** From the key to the first pull. Until then, it only hums. */
  warmUp: 7,
  /**
   * A full battery lasts for so long, and needs so long to get full. That takes
   * much longer for whoever has drained it.
   */
  batterySteps: 60,
  chargeSteps: 60,
  drainedChargeSteps: 110,
  /** With less than this share, it does not even start. */
  leastCharge: 0.25,
  /** Whoever falls off sits there for a moment. */
  daze: 45,
  /** So long, scrap needs from the magnet to the ground. */
  scrapFall: 10,
  gameSteps: 38 * stepsPerSecond,
} as const;

/** Two operators stand next to each other, so that both have a name. */
const operatorDistance = 0.55;
/** In meters for each step, until somebody hangs where they belong. */
const liftSpeed = 0.3;
const fallGravity = 30;

export interface Pickup extends GameEvent {
  readonly position: number;
  /** The number of the piece. */
  readonly scrap: number;
}

/** Somebody has thrown everything into the press on the left (-1) or right. */
export interface Delivery extends GameEvent {
  readonly position: number;
  readonly side: number;
}

/** Somebody sticks to the magnet, with everything they carry. */
export interface Catch extends GameEvent {
  readonly position: number;
}

/** A piece that was lying around does the same. */
export interface Lift extends GameEvent {
  readonly scrap: number;
}

/** The current is off, and all scrap falls down from here. */
export interface Release extends GameEvent {
  readonly x: number;
  readonly z: number;
}

interface YardNews {
  readonly pickups: readonly Pickup[];
  readonly deliveries: readonly Delivery[];
  readonly catches: readonly Catch[];
  readonly lifts: readonly Lift[];
  readonly releases: readonly Release[];
}

export interface ScrapMagnetDetails extends YardNews {
  readonly seed: number;
  readonly figureCount: number;
}

export interface Piece {
  readonly id: number;
  readonly kind: ScrapKind;
}

/** A piece on the ground. */
export interface Scrap extends Piece {
  readonly x: number;
  readonly z: number;
  /** Before that, it is still in the air. */
  readonly comesAt: number;
  /** Whether it has fallen off the magnet, and not over the fence. */
  readonly isDropped: boolean;
}

/** A piece on the magnet, and where, seen from its middle. */
export interface StuckPiece extends Piece {
  readonly x: number;
  readonly z: number;
  readonly since: number;
}

export interface ScrapState {
  readonly scraps: readonly Scrap[];
  readonly stuck: readonly StuckPiece[];
  /** What everybody carries, by position. */
  readonly loads: readonly (readonly Piece[])[];
  /** The cubes that both presses have made. */
  readonly pressed: number;
  /** How many pieces there have been. */
  readonly count: number;
}

export interface Magnet {
  readonly x: number;
  readonly z: number;
  /** Of its lower side. */
  readonly y: number;
  /** From 0 to 1. */
  readonly battery: number;
  /** How long the current has been on, or 0. */
  readonly onSteps: number;
  readonly isPulling: boolean;
  /**
   * Whoever drains the battery has to wait until it is full again. Otherwise, it
   * would be best to never let go of the key.
   */
  readonly isDrained: boolean;
}

/** The yard, the magnet above it, and all the scrap. */
export class Scrapyard {
  readonly figureCount: number;
  readonly operatorCount: number;
  readonly plan: YardPlan;
  readonly #seed: number;
  readonly #arena: Arena;
  readonly #pickups: EventLog<Pickup>;
  readonly #deliveries: EventLog<Delivery>;
  readonly #catches: EventLog<Catch>;
  readonly #lifts: EventLog<Lift>;
  readonly #releases: EventLog<Release>;
  readonly #states: Timeline<ScrapState>;
  #own: number | undefined;

  constructor({ seed, figureCount, ...news }: ScrapMagnetDetails) {
    this.#seed = seed;
    this.figureCount = figureCount;
    this.operatorCount = countSmallerTeam(figureCount);
    this.plan = plans[figureCount < 6 ? 4 : 6];
    const { halfWidth, halfDepth, scrapCount: count } = this.plan;
    this.#arena = { halfWidth, halfDepth, edge: "WALL" };
    const scraps = Array.from({ length: count }, (_, id) => this.#place(id, 0));
    const loads = Array.from({ length: figureCount }, () => []);
    this.#states = new Timeline<ScrapState>(
      { scraps, stuck: [], loads, pressed: 0, count },
      (state, step) => this.#advance(state, step),
    );
    const onChange = (step: number) => this.#states.changeFrom(step);
    const isSame = (guess: Catch, known: Catch) =>
      guess.position === known.position && guess.step === known.step;
    const isSamePiece = (guess: Lift, known: Lift) =>
      guess.scrap === known.scrap && guess.step === known.step;
    this.#pickups = new EventLog<Pickup>({ isSame: isSamePiece, onChange });
    this.#deliveries = new EventLog<Delivery>({ isSame, onChange });
    this.#catches = new EventLog<Catch>({ isSame, onChange });
    this.#lifts = new EventLog<Lift>({ isSame: isSamePiece, onChange });
    this.#releases = new EventLog<Release>({
      isSame: (guess, known) => guess.step === known.step,
      onChange,
    });
    this.learn(news);
  }

  /** What the server says. Only adds something to what it said before. */
  learn(news: YardNews): void {
    this.#pickups.learn(news.pickups);
    this.#deliveries.learn(news.deliveries);
    this.#catches.learn(news.catches);
    this.#lifts.learn(news.lifts);
    this.#releases.learn(news.releases);
  }

  /** A page can only be sure about its own figure, or about nobody with -1. */
  guessOnlyFor(own: number): void {
    this.#own = own;
  }

  get #logs() {
    return [
      this.#pickups,
      this.#deliveries,
      this.#catches,
      this.#lifts,
      this.#releases,
    ];
  }

  /** Only for the server, for which nothing is a guess. */
  confirm(): void {
    for (const log of this.#logs) log.confirm();
  }

  get news(): YardNews {
    return {
      pickups: this.#pickups.known,
      deliveries: this.#deliveries.known,
      catches: this.#catches.known,
      lifts: this.#lifts.known,
      releases: this.#releases.known,
    };
  }

  isOperator(position: number): boolean {
    return position < this.operatorCount;
  }

  /** With two of them, one drives and the other one has the switch. */
  hasSwitch(position: number): boolean {
    return position === this.operatorCount - 1;
  }

  stateAt(step: number): ScrapState {
    return this.#states.at(step);
  }

  /** When somebody was caught for the last time. */
  findLatestCatch(position: number, step: number): Catch | undefined {
    return this.#catches.all.findLast(
      (one) => one.position === position && one.step <= step,
    );
  }

  /** When somebody took a piece for the last time. */
  findLatestPickup(position: number, step: number): Pickup | undefined {
    return this.#pickups.all.findLast(
      (one) => one.position === position && one.step <= step,
    );
  }

  /** When somebody has thrown something into a press for the last time. */
  findLatestDeliveryOf(position: number, step: number): Delivery | undefined {
    return this.#deliveries.all.findLast(
      (one) => one.position === position && one.step <= step,
    );
  }

  /** The same for one of the presses. */
  findLatestDeliveryTo(side: number, step: number): Delivery | undefined {
    return this.#deliveries.all.findLast(
      (one) => one.side === side && one.step <= step,
    );
  }

  /** How many cubes one of the presses has made. */
  countDeliveriesTo(side: number, step: number): number {
    return this.#deliveries.all.filter(
      (one) => one.side === side && one.step <= step,
    ).length;
  }

  countCatches(step: number): number {
    return this.#catches.all.filter((one) => one.step <= step).length;
  }

  /** Whoever gets this far away from the middle throws everything in. */
  get pressX(): number {
    return this.plan.halfWidth - scrapMagnet.pressDepth;
  }

  /** How far from the middle the magnet gets: its reach ends at the presses. */
  get craneHalfWidth(): number {
    return this.pressX - this.plan.reach;
  }

  get craneHalfDepth(): number {
    return this.plan.halfDepth - 1.1;
  }

  /** How far to the right of its middle an operator stands on the magnet. */
  offsetOf(position: number): number {
    if (this.operatorCount === 1) return 0;
    return position === 0 ? -operatorDistance : operatorDistance;
  }

  findMagnet(pawns: readonly Pawn[]): Magnet {
    const driver = pawns[0];
    if (!driver) throw new Error("Nobody drives the crane");
    const onSteps = driver.ride?.marks[1] ?? 0;
    return {
      x: driver.x - this.offsetOf(0),
      y: driver.y - scrapMagnet.plateHeight,
      z: driver.z,
      battery: driver.ride?.gauges[0] ?? 1,
      onSteps,
      isPulling: onSteps > scrapMagnet.warmUp,
      isDrained: driver.ride?.marks[2] === 1,
    };
  }

  /** Where somebody hangs who sticks to the magnet, seen from its middle. */
  slotOf(position: number): { x: number; z: number } {
    const slots = [-0.75, 0.75, 0, 0.1];
    const slot = position - this.operatorCount;
    // At the front edge, where everybody can see who it is.
    return { x: slots[slot] ?? 0, z: slot === 3 ? -0.4 : 0.55 };
  }

  createPawns(): Pawn[] {
    const { hoverHeight, plateHeight } = scrapMagnet;
    const { halfDepth } = this.plan;
    const runnerCount = this.figureCount - this.operatorCount;
    return Array.from({ length: this.figureCount }, (_, position) => {
      if (this.isOperator(position)) {
        const pawn = createPawn(this.offsetOf(position), 1 - halfDepth);
        const y = round(hoverHeight + plateHeight);
        const ride = { gauges: [1], marks: [packKeys(idle), 0, 0] };
        return { ...pawn, y, ride };
      }
      const place = position - this.operatorCount;
      // They take turns, so that both presses have somebody close by.
      const side = place % 2 === 0 ? -1 : 1;
      const share = (place + 0.5) / runnerCount - 0.5;
      const z = share * 2 * (halfDepth - 0.4);
      const x = side * (this.pressX - 0.4);
      return { ...createPawn(x, z), facingX: -side, facingZ: 0 };
    });
  }

  /** Lets the ones fly the magnet, and the others run. */
  readonly move: MovePawns = (pawns, inputs, step) => {
    for (const log of this.#logs) log.forget(step);
    const state = this.stateAt(step - 1);
    const operators = this.#operate(pawns, inputs);
    const magnet = this.findMagnet(operators);
    this.#moveScrap(this.findMagnet(pawns), magnet, state, step);
    const walked = movePawns(
      // Whoever hangs or sits somewhere is in nobody's way.
      pawns.map((pawn, position) =>
        this.isRunning(pawn, position) ? pawn : { ...pawn, y: -1 },
      ),
      inputs.map((input, position) =>
        slowDown(input, state.loads[position]?.length ?? 0),
      ),
      this.#arena,
    );
    return pawns.map((pawn, position) => {
      const operator = operators[position];
      if (operator) return operator;
      if (pawn.ride) return this.#hang(pawn, position, magnet);
      const moved = walked[position];
      if (!moved || !this.isRunning(pawn, position)) return comeDown(pawn);
      return this.#judge(moved, position, magnet, state, step);
    });
  };

  isRunning(pawn: Pawn, position: number): boolean {
    return !this.isOperator(position) && !pawn.ride && pawn.staggerSteps === 0;
  }

  #mayDecideFor(position: number): boolean {
    return position === (this.#own ?? position);
  }

  /** Returns the pawns of the operators, with the magnet below them. */
  #operate(pawns: readonly Pawn[], inputs: readonly Input[]): Pawn[] {
    const operators = pawns.slice(0, this.operatorCount);
    const { warmUp, batterySteps, leastCharge } = scrapMagnet;
    const before = this.findMagnet(pawns);
    const keys = inputs[this.operatorCount - 1] ?? idle;
    const isDown = keys.jump || keys.shove;
    const isOn = before.onSteps > 0;
    const chargeSteps = before.isDrained
      ? scrapMagnet.drainedChargeSteps
      : scrapMagnet.chargeSteps;
    const canStart = !before.isDrained && before.battery >= leastCharge;
    const isStarting = isDown && (isOn || canStart);
    const battery = round(
      isOn
        ? Math.max(0, before.battery - 1 / batterySteps)
        : Math.min(1, before.battery + 1 / chargeSteps),
    );
    const onSteps = isStarting && battery > 0 ? before.onSteps + 1 : 0;
    const isDrained = battery === 0 || (before.isDrained && battery < 1);
    const driver = operators[0];
    if (!driver) return [];
    const speed =
      onSteps > warmUp
        ? scrapMagnet.magnetSpeedWithCurrent
        : scrapMagnet.magnetSpeed;
    const driven = this.#drive(driver, inputs[0] ?? idle, speed);
    return operators.map((pawn, position) => ({
      ...pawn,
      x: round(driven.x - this.offsetOf(0) + this.offsetOf(position)),
      z: driven.z,
      velocityX: driven.velocityX,
      velocityZ: driven.velocityZ,
      ride: {
        gauges: [battery],
        // The keys tell every page what somebody most likely does next.
        marks: [packKeys(inputs[position] ?? idle), onSteps, isDrained ? 1 : 0],
      },
    }));
  }

  /** Heavy things need a moment to start, and one to stop. */
  #drive(pawn: Pawn, { x, z }: Input, speed: number): Pawn {
    const length = Math.max(1, Math.sqrt(x * x + z * z));
    const missingX = (x / length) * speed - pawn.velocityX;
    const missingZ = (z / length) * speed - pawn.velocityZ;
    const missing = Math.sqrt(missingX * missingX + missingZ * missingZ);
    const change = scrapMagnet.magnetAcceleration / stepsPerSecond;
    const share = missing > change ? change / missing : 1;
    const velocityX = pawn.velocityX + missingX * share;
    const velocityZ = pawn.velocityZ + missingZ * share;
    const limit = (value: number, most: number) =>
      Math.min(most, Math.max(-most, value));
    const offset = this.offsetOf(0);
    const middleX = pawn.x - offset + velocityX / stepsPerSecond;
    const middleZ = pawn.z + velocityZ / stepsPerSecond;
    return {
      ...pawn,
      x: round(limit(middleX, this.craneHalfWidth) + offset),
      z: round(limit(middleZ, this.craneHalfDepth)),
      velocityX: round(velocityX),
      velocityZ: round(velocityZ),
    };
  }

  /** A magnet does not care who the metal belongs to. */
  #moveScrap(
    before: Magnet,
    { x, z, isPulling }: Magnet,
    { scraps, stuck }: ScrapState,
    step: number,
  ): void {
    // Whoever is up there sees it first, everybody else hears it from the server.
    const mayDecide = this.#own === undefined || this.isOperator(this.#own);
    if (!mayDecide) return;
    if (before.isPulling && !isPulling && stuck.length > 0) {
      this.#releases.guess({ step, x: round(x), z: round(z) });
    }
    if (!isPulling) return;
    const reach = this.plan.reach * 0.8;
    for (const scrap of scraps) {
      if (scrap.comesAt > step || findDistance(scrap, { x, z }) > reach)
        continue;
      this.#lifts.guess({ step, scrap: scrap.id });
    }
  }

  /** What happens to somebody who runs around, and what they do on the way. */
  #judge(
    pawn: Pawn,
    position: number,
    magnet: Magnet,
    { scraps, loads, pressed }: ScrapState,
    step: number,
  ): Pawn {
    const load = loads[position] ?? [];
    const mayDecide = this.#mayDecideFor(position);
    const isAtPress =
      Math.abs(pawn.x) + bodyRadius > this.pressX &&
      Math.abs(pawn.z) < scrapMagnet.pressHalfDepth;
    if (isAtPress && load.length === scrapMagnet.fullLoad) {
      if (mayDecide && pressed < this.plan.target) {
        this.#deliveries.guess({ step, position, side: Math.sign(pawn.x) });
      }
      return pawn;
    }
    const pulled = this.#pull(pawn, magnet, load.length);
    const isStuck =
      load.length > 0 &&
      magnet.isPulling &&
      findDistance(pulled, magnet) < scrapMagnet.stickDistance;
    if (isStuck) {
      if (mayDecide) this.#catches.guess({ step, position });
      const ride = { gauges: [], marks: [step] };
      return { ...pulled, ride, staggerSteps: 1, velocityY: 1 };
    }
    if (load.length < scrapMagnet.fullLoad && mayDecide) {
      const scrap = scraps.find(
        (one) =>
          one.comesAt <= step &&
          // Two who come at the same time do not get the same piece.
          !this.#pickups.all.some((pickup) => isLatest(pickup, one)) &&
          findDistance(one, pulled) < scrapMagnet.grabDistance,
      );
      if (scrap) this.#pickups.guess({ step, position, scrap: scrap.id });
    }
    return pulled;
  }

  /** Drags somebody over the ground, the more metal they carry the harder. */
  #pull(pawn: Pawn, magnet: Magnet, count: number): Pawn {
    const distance = findDistance(pawn, magnet);
    const { reach } = this.plan;
    if (!magnet.isPulling || count === 0 || distance > reach) return pawn;
    const { pull, weakestPull } = scrapMagnet;
    const strongest = pull[Math.min(count, pull.length - 1) as 0] ?? 0;
    const speed = strongest * (1 - (1 - weakestPull) * (distance / reach));
    const way = Math.min(distance, speed / stepsPerSecond);
    const share = distance > 0 ? way / distance : 0;
    return {
      ...pawn,
      x: round(pawn.x + (magnet.x - pawn.x) * share),
      z: round(pawn.z + (magnet.z - pawn.z) * share),
    };
  }

  /** Goes wherever the magnet goes, until the current is off. */
  #hang(pawn: Pawn, position: number, magnet: Magnet): Pawn {
    if (!magnet.isPulling) {
      const { ride: _, ...rest } = pawn;
      return comeDown({ ...rest, velocityX: 0, velocityY: 0, velocityZ: 0 });
    }
    const slot = this.slotOf(position);
    const approach = (from: number, to: number) =>
      round(from + (to - from) * 0.35);
    return {
      ...pawn,
      x: approach(pawn.x, magnet.x + slot.x),
      y: round(Math.min(magnet.y, pawn.y + liftSpeed)),
      z: approach(pawn.z, magnet.z + slot.z),
      velocityX: 0,
      // Nobody up there stands on anything.
      velocityY: 1,
      velocityZ: 0,
      staggerSteps: 1,
    };
  }

  #advance(before: ScrapState, step: number): ScrapState {
    const now = <Event extends GameEvent>(log: EventLog<Event>) =>
      log.all.filter((event) => event.step === step);
    const pickups = now(this.#pickups);
    const deliveries = now(this.#deliveries);
    const catches = now(this.#catches);
    const lifts = now(this.#lifts);
    const [release] = now(this.#releases);
    const count =
      pickups.length + deliveries.length + catches.length + lifts.length;
    if (count === 0 && !release) return before;
    let { scraps, stuck, pressed } = before;
    let nextId = before.count;
    const loads = [...before.loads];
    const take = (id: number) => {
      const piece = scraps.find((scrap) => scrap.id === id);
      scraps = scraps.filter((scrap) => scrap !== piece);
      return piece;
    };
    for (const { position, scrap } of pickups) {
      const piece = take(scrap);
      if (piece) loads[position] = [...(loads[position] ?? []), piece];
    }
    for (const { position } of deliveries) {
      const load = loads[position] ?? [];
      pressed++;
      loads[position] = [];
      const comesAt = step + scrapMagnet.refill;
      const fresh = load.map(() => this.#place(nextId++, comesAt));
      scraps = [...scraps, ...fresh];
    }
    const stick = (piece: Piece) => {
      const { x, z } = spreadOut(piece.id);
      const { id, kind } = piece;
      stuck = [...stuck, { id, kind, x, z, since: step }];
    };
    for (const { position } of catches) {
      for (const piece of loads[position] ?? []) stick(piece);
      loads[position] = [];
    }
    for (const { scrap } of lifts) {
      const piece = take(scrap);
      if (piece) stick(piece);
    }
    if (release) {
      scraps = [...scraps, ...stuck.map((one) => this.#drop(one, release))];
      stuck = [];
    }
    return { scraps, stuck, loads, pressed, count: nextId };
  }

  /** Falls off the magnet, but never out of the yard or into a press. */
  #drop({ id, kind, x, z }: StuckPiece, release: Release): Scrap {
    const limit = (value: number, most: number) =>
      round(Math.min(most, Math.max(-most, value)));
    return {
      id,
      kind,
      x: limit(release.x + 1.5 * x, this.pressX - 1.2),
      z: limit(release.z + 1.5 * z, this.plan.halfDepth - 0.7),
      comesAt: release.step + scrapMagnet.scrapFall,
      isDropped: true,
    };
  }

  /** Where a new piece lies only depends on its number. */
  #place(id: number, comesAt: number): Scrap {
    const random = createRandom(this.#seed + id * 7919);
    // The first numbers of similar seeds are similar, too.
    random();
    const between = (most: number) => round((random() * 2 - 1) * most);
    return {
      id,
      kind: scrapKinds[id % scrapKinds.length] ?? "GEAR",
      x: between(this.plan.halfWidth * scrapMagnet.scrapShare),
      z: between(this.plan.halfDepth - 0.7),
      comesAt: Math.round(comesAt),
      isDropped: false,
    };
  }
}

/** Whether this is about the piece as it lies there now, and not from before. */
function isLatest(pickup: Pickup, scrap: Scrap): boolean {
  return pickup.scrap === scrap.id && pickup.step >= scrap.comesAt;
}

/** Below the magnet, so that no two pieces hang in the same place. */
function spreadOut(id: number): { x: number; z: number } {
  const random = createRandom(id * 131 + 7);
  random();
  return {
    x: round((random() * 2 - 1) * 0.85),
    z: round((random() * 2 - 1) * 0.6),
  };
}

function findDistance(
  one: { x: number; z: number },
  other: { x: number; z: number },
): number {
  const [x, z] = [one.x - other.x, one.z - other.z];
  return Math.sqrt(x * x + z * z);
}

/** Metal is heavy, and there is nobody here to shove. */
function slowDown(input: Input, count: number): Input {
  const { pace } = scrapMagnet;
  const share = pace[Math.min(count, pace.length - 1) as 0] ?? 1;
  const length = Math.sqrt(input.x * input.x + input.z * input.z);
  const scale = length > 1 ? share / length : share;
  return { ...input, x: input.x * scale, z: input.z * scale, shove: false };
}

/** Falls down, and then sits there for a moment. */
function comeDown(pawn: Pawn): Pawn {
  if (pawn.y <= 0) {
    return { ...pawn, staggerSteps: Math.max(0, pawn.staggerSteps - 1) };
  }
  const velocityY = pawn.velocityY - fallGravity / stepsPerSecond;
  const y = round(pawn.y + velocityY / stepsPerSecond);
  if (y > 0) {
    return { ...pawn, y, velocityY: round(velocityY), staggerSteps: 1 };
  }
  return { ...pawn, y: 0, velocityY: 0, staggerSteps: scrapMagnet.daze };
}

/** What somebody most likely does next, by nothing but their pawn. */
export function guessInput(pawn: Pawn): Input {
  if (pawn.ride?.gauges.length) return unpackKeys(pawn.ride.marks[0] ?? 4);
  const speed = Math.abs(pawn.velocityX) + Math.abs(pawn.velocityZ);
  if (speed < 1 || pawn.staggerSteps > 0) return idle;
  return { ...idle, x: pawn.facingX, z: pawn.facingZ };
}

export function createScrapMagnetRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & {
  readonly details: ScrapMagnetDetails;
  readonly yard: Scrapyard;
} {
  const seed = drawInteger(random, 0, 2 ** 31 - 1);
  const yard = new Scrapyard({
    seed,
    figureCount,
    pickups: [],
    deliveries: [],
    catches: [],
    lifts: [],
    releases: [],
  });
  const everybody = Array.from({ length: figureCount }, (_, index) => index);
  const operators = everybody.filter((position) => yard.isOperator(position));
  const runners = everybody.filter((position) => !yard.isOperator(position));
  let latest = 0;
  const isPressFull = () => yard.stateAt(latest).pressed >= yard.plan.target;

  return {
    yard,
    pawns: yard.createPawns(),
    get details() {
      return { seed, figureCount, ...yard.news };
    },
    step(pawns, inputs, step) {
      latest = step;
      const moved = yard.move(pawns, inputs, step);
      yard.confirm();
      return moved;
    },
    get isOver() {
      return isPressFull() || latest >= scrapMagnet.gameSteps;
    },
    rank: () => (isPressFull() ? [runners, operators] : [operators, runners]),
  };
}
