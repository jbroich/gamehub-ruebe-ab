// Abrissbirne: a wrecking ball swings across the roof of a container, back and
// forth, and never the same way twice. Its shadow shows where it comes through,
// and somebody always drops the wages right there, just before it does. So
// everybody has to get in, and out again in time. Whoever is hit flies, and loses
// one of their pay packets.

import {
  bodyRadius,
  createPawn,
  hasFallen,
  movePawns,
  round,
  stepsPerSecond,
  type Arena,
  type MovePawns,
  type Pawn,
} from "../movement.ts";
import { findDistance, type Place } from "./circle.ts";
import { findGrowth, growField } from "./field-size.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";
import { ShoveWatch } from "./shove-watch.ts";
import { stumble } from "./stumble.ts";

/** Every number of the rules. Lengths are in meters. */
export const wreckingBall = {
  ballRadius: 0.95,
  /** From the middle of the roof of four to where the ball turns around. */
  turnX: 10,
  /** The turns are so far away from the middle at most, to the back or front. */
  turnZ: 3.4,
  /** Two turns in a row on the same side differ by at least this much. */
  leastChange: 1.6,
  /** How far the ball rises on its way to the turn. */
  riseHeight: 4,
  /** Below its lowest point. Nobody fits in there, not even lying down. */
  gap: 0.12,
  /** Until then, the ball hangs still, and everybody may look around. */
  firstStep: 0.9 * stepsPerSecond,
  /** How long the first swing takes from one side to the other, and the last. */
  firstSwingSteps: 3 * stepsPerSecond,
  lastSwingSteps: 1.6 * stepsPerSecond,
  /** Each swing is so much shorter than the one before. */
  swingRatio: 0.955,
  /** After so many swings, it is over. */
  swingCount: 16,
  /** In so many of the last ones, more packets fall. */
  richSwings: 5,
  /** So long before the ball passes there, the packet lands, first and last. */
  firstScramble: 1.15 * stepsPerSecond,
  lastScramble: 0.85 * stepsPerSecond,
  /** Whoever is so close to it grabs it. A bit more than it looks. */
  grabDistance: 1,
  /** So long after a shove, a hit is the fault of whoever shoved. */
  creditSeconds: 1.2,
  /** How whoever has shoved somebody stumbles after them. */
  lungeSpeed: 9,
  lungeSteps: 13,
  /** From up there, whoever was hit drops back onto the roof. */
  returnHeight: 4,
  /** The ball has left the roof after this share of a swing. */
  clearShare: 0.7,
  /** How tall somebody is whom the ball has to hit. */
  bodyHeight: 1.7,
  /** So close, the ball really touches somebody, and not just their collar. */
  leniency: 0.18,
} as const;

/** From the middle of the shadow, whoever is closer than this gets hit. */
export const laneHalfWidth =
  wreckingBall.ballRadius + bodyRadius - wreckingBall.leniency;

/** A pawn that has fallen this deep was out of sight for a while. */
const lowestHeight = -20;

/** One way of the ball across the roof. */
export interface Swing {
  /** Counted from 0. In even ones, the ball goes to the right. */
  readonly number: number;
  /** In this step it turns around, */
  readonly from: number;
  /** and in this one again. */
  readonly to: number;
}

/** One of the pay packets of a swing. Everybody sees at once where it lands. */
export interface Packet {
  /** To which swing it belongs. */
  readonly swing: number;
  readonly x: number;
  readonly z: number;
  /** In this step it can be grabbed, */
  readonly landsAt: number;
  /** and from this one on, the ball has smashed it. */
  readonly smashedAt: number;
  readonly taken?: { readonly by: number; readonly step: number };
}

/** Somebody who was hit. */
export interface Hit {
  readonly step: number;
  readonly position: number;
  /** Who shoved them in front of the ball, if anybody did. */
  readonly by?: number;
}

/** What pages have to know. */
export interface WreckingBallDetails {
  readonly figureCount: number;
  /**
   * Where the ball turns around, to the back or to the front. A new place is only
   * added once its shadow can be seen.
   */
  readonly turns: readonly number[];
  /** How many pay packets everybody has, by the position of the pawns. */
  readonly points: readonly number[];
  /** Those of the shadow that can be seen, from left to right. */
  readonly packets: readonly Packet[];
  readonly lastHit?: Hit;
  readonly isOver?: true;
}

export function findRoof(figureCount: number) {
  return growField({ halfWidth: 5.4, halfDepth: 2.9 }, figureCount);
}

/**
 * With only one for everybody, most of them would never have a chance. In the
 * last swings, there is one more, so that nothing is decided too early.
 */
export function countPackets(figureCount: number, swing: number): number {
  const { swingCount, richSwings } = wreckingBall;
  const isRich = swing >= swingCount - richSwings;
  return Math.ceil(figureCount / 2) + (isRich ? 1 : 0);
}

/** Everything the ball does, for a whole game. */
export const swings: readonly Swing[] = planSwings();

function planSwings(): Swing[] {
  const { firstSwingSteps, lastSwingSteps, swingRatio, swingCount } =
    wreckingBall;
  let from: number = wreckingBall.firstStep;
  let length: number = firstSwingSteps;
  return Array.from({ length: swingCount }, (_, number) => {
    const to = from + Math.round(length);
    const swing = { number, from, to };
    from = to;
    length = Math.max(lastSwingSteps, length * swingRatio);
    return swing;
  });
}

export const lastStep = swings.at(-1)?.to ?? 0;

export function findSwing(step: number): Swing {
  const swing = swings.find(({ to }) => step < to) ?? swings.at(-1);
  if (!swing) throw new Error("The ball never swings");
  return swing;
}

/** In this step the ball has left the roof, and the next shadow appears. */
export function findClearStep({ from, to }: Swing): number {
  return Math.round(from + (to - from) * wreckingBall.clearShare);
}

/** The straight line the ball follows during a swing, seen from above. */
export interface Lane {
  readonly from: Place;
  readonly to: Place;
}

/** The ball, as far as anybody knows where it goes. */
export class Ball {
  /** Whatever the server says from now on, this is what counts. */
  details: WreckingBallDetails;
  readonly halfWidth: number;
  readonly halfDepth: number;
  /** As far behind the edge of every roof, so that nobody is ever surprised. */
  readonly turnX: number;
  readonly #arena: Arena;

  constructor(details: WreckingBallDetails) {
    this.details = details;
    const roof = findRoof(details.figureCount);
    this.halfWidth = roof.halfWidth;
    this.halfDepth = roof.halfDepth;
    const { width } = findGrowth(details.figureCount);
    this.turnX = round(wreckingBall.turnX * width);
    this.#arena = { ...roof, edge: "WALL" };
  }

  /** Nothing as long as nobody can see it yet. */
  findLane({ number }: Swing): Lane | undefined {
    const from = this.#findTurn(number);
    const to = this.#findTurn(number + 1);
    return from && to && { from, to };
  }

  #findTurn(number: number): Place | undefined {
    const z = this.details.turns[number];
    if (z === undefined) return undefined;
    return {
      x: number % 2 === 0 ? -this.turnX : this.turnX,
      z,
    };
  }

  /** The shadow everybody looks at: of this swing, and then of the next one. */
  findShadow(step: number): { swing: Swing; lane: Lane } | undefined {
    const current = findSwing(step);
    const isClear = step >= findClearStep(current);
    const swing = isClear ? swings[current.number + 1] : current;
    const lane = swing && this.findLane(swing);
    return swing && lane && { swing, lane };
  }

  /** When the ball passes a place on its way. */
  findArrival(swing: Swing, place: Place): number {
    const lane = this.findLane(swing);
    if (!lane) return Infinity;
    const { along } = findPlaceInLane(place, lane);
    for (let step = swing.from; step < swing.to; step++) {
      if (findPlaceInLane(this.placeAt(step), lane).along >= along) return step;
    }
    return swing.to;
  }

  /** The middle of the ball. */
  placeAt(step: number): Place & { y: number } {
    const swing = findSwing(step);
    const lane = this.findLane(swing);
    const { ballRadius, gap, riseHeight } = wreckingBall;
    if (!lane) return { x: -this.turnX, y: riseHeight, z: 0 };
    const progress = Math.max(0, (step - swing.from) / (swing.to - swing.from));
    // Slow at the turns and fast in the middle, like every pendulum.
    const share = (1 - Math.cos(Math.PI * Math.min(1, progress))) / 2;
    const { from, to } = lane;
    return {
      x: round(from.x + (to.x - from.x) * share),
      y: round(gap + ballRadius + riseHeight * (2 * share - 1) ** 2),
      z: round(from.z + (to.z - from.z) * share),
    };
  }

  readonly move: MovePawns = (pawns, inputs, step) => {
    const returned = pawns.map((pawn, position) =>
      pawn.y <= lowestHeight ? this.#return(position, pawns, step) : pawn,
    );
    const ball = this.placeAt(step);
    const { lungeSpeed, lungeSteps } = wreckingBall;
    return movePawns(returned, inputs, this.#arena).map((moved, position) => {
      const before = pawns[position] as Pawn;
      const pawn = stumble(moved, before, lungeSpeed, lungeSteps);
      const isGone = !this.details.isOver && isHit(pawn, ball);
      return isGone ? strike(pawn) : pawn;
    });
  };

  /** Drops from above at the back, where neither the ball nor anybody else is. */
  #return(position: number, pawns: readonly Pawn[], step: number): Pawn {
    const z = bodyRadius - this.halfDepth;
    const shadow = this.findShadow(step);
    const rate = (x: number) => {
      const distances = pawns
        .filter((pawn, index) => index !== position && !hasFallen(pawn))
        .map((pawn) => findDistance(pawn, { x, z }));
      const lane =
        shadow && Math.abs(findPlaceInLane({ x, z }, shadow.lane).aside);
      return Math.min(...distances, 3, (lane ?? 3) * 1.4);
    };
    const [first = 0, ...rest] = [-0.8, -0.4, 0, 0.4, 0.8].map((share) =>
      round(share * this.halfWidth),
    );
    const x = rest.reduce(
      (best, next) => (rate(next) > rate(best) ? next : best),
      first,
    );
    return { ...createPawn(x, z), y: wreckingBall.returnHeight };
  }
}

/** Where somebody is, as seen from the ball on its way. */
export function findPlaceInLane(
  place: Place,
  { from, to }: Lane,
): { along: number; aside: number } {
  const way = { x: to.x - from.x, z: to.z - from.z };
  const length = findDistance(from, to);
  const [x, z] = [place.x - from.x, place.z - from.z];
  return {
    along: (x * way.x + z * way.z) / length,
    aside: (x * way.z - z * way.x) / length,
  };
}

export function isInLane(place: Place, lane: Lane): boolean {
  return Math.abs(findPlaceInLane(place, lane).aside) < laneHalfWidth;
}

function isHit(pawn: Pawn, ball: Place & { y: number }): boolean {
  if (hasFallen(pawn)) return false;
  const { ballRadius, bodyHeight } = wreckingBall;
  const isBelow = ball.y - ballRadius < pawn.y + bodyHeight;
  return isBelow && findDistance(pawn, ball) < laneHalfWidth;
}

/** For the rules, they just fall. How they fly is up to the scene. */
function strike(pawn: Pawn): Pawn {
  return { ...pawn, y: -0.1, velocityX: 0, velocityY: 0, velocityZ: 0 };
}

/** In two rows, so that nobody is closer to the first shadow by chance. */
export function createWreckingBallPawns(figureCount: number): Pawn[] {
  const width = 2 * findRoof(figureCount).halfWidth - 2;
  return Array.from({ length: figureCount }, (_, position) =>
    createPawn(
      ((position + 0.5) / figureCount - 0.5) * width,
      position % 2 === 0 ? -0.9 : 0.9,
    ),
  );
}

export function createWreckingBallRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & {
  readonly ball: Ball;
  readonly details: WreckingBallDetails;
} {
  const everybody = Array.from({ length: figureCount }, (_, index) => index);
  const ball = new Ball({
    figureCount,
    turns: [drawTurn(), drawTurn()],
    points: everybody.map(() => 0),
    packets: [],
  });
  const shoves = new ShoveWatch(wreckingBall.creditSeconds);
  dropPackets(swings[0] as Swing);

  function drawTurn(before?: number): number {
    const { turnZ, leastChange } = wreckingBall;
    for (;;) {
      const z = round((2 * random() - 1) * turnZ);
      if (before === undefined || Math.abs(z - before) >= leastChange) return z;
    }
  }

  /** All over the shadow, but never where a fence is in the way. */
  function dropPackets(swing: Swing): void {
    const lane = ball.findLane(swing);
    if (!lane) return;
    const { firstScramble, lastScramble, swingCount } = wreckingBall;
    const slope = (lane.to.z - lane.from.z) / (lane.to.x - lane.from.x);
    const [mostX, mostZ] = [ball.halfWidth - 1.2, ball.halfDepth - 0.7];
    const share = swing.number / (swingCount - 1);
    const scramble = firstScramble + (lastScramble - firstScramble) * share;
    const count = countPackets(figureCount, swing.number);
    // Everyone has a part of the roof of its own, with some air in between.
    const part = (2 * mostX) / count;
    const packets = Array.from({ length: count }, (_, index): Packet => {
      const reach = count > 1 ? 0.3 + 0.4 * random() : random();
      const x = round((index + reach) * part - mostX);
      const middleZ = lane.from.z + (x - lane.from.x) * slope;
      const aside = middleZ + (random() - 0.5) * 0.8;
      const z = round(Math.min(mostZ, Math.max(-mostZ, aside)));
      const smashedAt = ball.findArrival(swing, { x, z });
      const landsAt = smashedAt - Math.round(scramble);
      return { swing: swing.number, x, z, landsAt, smashedAt };
    });
    ball.details = { ...ball.details, packets };
  }

  /** The next shadow appears as soon as the ball has left the roof. */
  function announce(swing: Swing): void {
    const { turns } = ball.details;
    const next = swings[swing.number + 1];
    if (!next || turns.length > next.number + 1) return;
    const turn = drawTurn(turns[swing.number]);
    ball.details = { ...ball.details, turns: [...turns, turn] };
    dropPackets(next);
  }

  function addPoints(position: number, gain: number): void {
    const points = ball.details.points.map((count, at) =>
      at === position ? Math.max(0, count + gain) : count,
    );
    ball.details = { ...ball.details, points };
  }

  /** The closest one gets it, unless they have just been shoved. */
  function grab(pawns: readonly Pawn[], index: number, step: number): void {
    const packet = ball.details.packets[index];
    if (!packet || packet.taken) return;
    if (step < packet.landsAt || step >= packet.smashedAt) return;
    const wayTo = (position: number) =>
      findDistance(pawns[position] as Pawn, packet);
    const [closest] = everybody
      .filter((position) => {
        const pawn = pawns[position] as Pawn;
        const isAble = pawn.staggerSteps === 0 && !hasFallen(pawn);
        return isAble && wayTo(position) < wreckingBall.grabDistance;
      })
      .toSorted((one, other) => wayTo(one) - wayTo(other));
    if (closest === undefined) return;
    const packets = ball.details.packets.map((one, at) =>
      at === index ? { ...one, taken: { by: closest, step } } : one,
    );
    ball.details = { ...ball.details, packets };
    addPoints(closest, 1);
  }

  function countHit(position: number, step: number): void {
    const by = shoves.takeCulprit(position, step);
    addPoints(position, -1);
    const lastHit = { step, position, ...(by !== undefined && { by }) };
    ball.details = { ...ball.details, lastHit };
  }

  return {
    ball,
    pawns: createWreckingBallPawns(figureCount),
    get details() {
      return ball.details;
    },
    step(pawns, inputs, step) {
      const moved = ball.move(pawns, inputs, step);
      if (ball.details.isOver) return moved;
      shoves.watch(pawns, moved, step);
      for (const position of everybody) {
        const isGone = hasFallen(moved[position] as Pawn);
        if (isGone && !hasFallen(pawns[position] as Pawn)) {
          countHit(position, step);
        }
      }
      for (const index of ball.details.packets.keys()) {
        grab(moved, index, step);
      }
      const swing = findSwing(step);
      if (step === findClearStep(swing)) {
        announce(swing);
        const isLast = swing.number === wreckingBall.swingCount - 1;
        if (isLast) ball.details = { ...ball.details, isOver: true };
      }
      return moved;
    },
    get isOver() {
      return ball.details.isOver === true;
    },
    rank() {
      const { points } = ball.details;
      return [...new Set(points)]
        .toSorted((one, other) => other - one)
        .map((count) => everybody.filter((at) => points[at] === count));
    },
  };
}
