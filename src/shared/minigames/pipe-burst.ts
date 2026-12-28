// Rohrbruch: three heavy pipes lie on the floor and swing around their joints.
// Water falls into one of them at a time. If it is pushed to the left, the first
// team gets the water, if it is pushed to the right, the second one.
//
// Pipes are pushed with the whole body, like a gate. So the far end is the better
// place, because the longer lever wins, and nobody gets past a pipe without
// jumping or going around it, where the water shoots out. Both tanks leak: the
// fuller, the faster. So it matters most who has the water late.

import {
  bodyRadius,
  createPawn,
  hasFallen,
  idle,
  movePawns,
  stepsPerSecond,
  type Arena,
  type Input,
  type Pawn,
} from "../movement.ts";
import type { Random } from "../random.ts";
import { approach, packKeys, roundVehicle } from "../vehicle.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";
import { cosineOf, sineOf } from "./trigonometry.ts";

/** Every number of the rules. Lengths are in meters, times in seconds. */
export const pipeBurst = {
  /** From its joint to its open end. */
  pipeLength: 3,
  pipeRadius: 0.3,
  /** Whoever jumps higher than that gets across. */
  pipeHeight: 0.5,
  /** From the middle to where a pipe rests, in radians. */
  widestSwing: 0.4668,
  /** From here on, a pipe rests in a drain. */
  dockedFrom: 0.97,
  /**
   * It takes more than this to get a resting pipe out of its drain. One who leans
   * against it is enough to hold it against one who pushes, but not against two.
   */
  holdForce: 0.4,
  /**
   * Water that shoots out of an open end presses the pipe to the closer side, as
   * strongly as this share of somebody at the far end. So whoever gets a pipe past
   * the middle has help, and two who are equally strong do not stand there forever.
   */
  recoil: 0.35,
  /** Without water, its weight still pulls a pipe the last bit of the way. */
  slidesFrom: 0.8,
  slidePace: 0.6,
  /** How fast it swings, in half swings, for one who pushes at its far end. */
  pushPace: 2.6,
  /** Two are faster than one, but not twice as fast. */
  pushWeight: 0.7,
  /** The water starts once everybody has found their keys. */
  startsAt: 1.5,
  /** How long the water falls into one pipe, and how long it takes to the next. */
  staySeconds: 4.7,
  travelSeconds: 1.1,
  /** How many pipes get water, one after the other. */
  stopCount: 7,
  /** Until the water has run through a pipe. */
  runSeconds: 0.45,
  /** How far it splashes out of an open end, and how fast it washes away. */
  jet: { reach: 2.9, halfWidth: 0.85, speed: 7, grip: 0.4 },
  /** In percent per second. */
  tankInflow: 14,
  /** The share of a tank that runs out per second. */
  tankLeak: 1 / 11,
  seconds: 42,
} as const;

const { pipeLength, pipeRadius, widestSwing } = pipeBurst;
const pipeCount = 3;
const pipeNumbers = Array.from({ length: pipeCount }, (_, pipe) => pipe);
const pipeDistance = 3.55;

/** Around these, the pipes swing. From above, the water falls into them. */
export const joints: readonly { readonly x: number; readonly z: number }[] =
  pipeNumbers.map((pipe) => ({
    x: (pipe - (pipeCount - 1) / 2) * pipeDistance,
    z: -2.4,
  }));

export const arena: Arena & { center: { x: number; z: number } } = {
  center: { x: 0, z: -0.2 },
  halfWidth: 6.3,
  halfDepth: 3.2,
  edge: "WALL",
};

/** Everything about the pipes at one moment. */
export interface Network {
  /** From -1, resting on the left, to 1. */
  readonly swings: readonly number[];
  /**
   * How far the water is: up to 0.5, it runs in, and from there on it comes out.
   * Once nothing follows, it goes back to 0.5, until the end of it has left.
   */
  readonly waters: readonly number[];
  /** Of the first and the second team, in percent. */
  readonly tanks: readonly [number, number];
}

/** The first pawn carries the network, so that every page can calculate it. */
export function readNetwork(pawns: readonly Pawn[]): Network {
  const gauges = pawns[0]?.ride?.gauges ?? [];
  const count = joints.length;
  const [first = 0, second = 0] = gauges.slice(2 * count);
  return {
    swings: pipeNumbers.map((pipe) => gauges[pipe] ?? 0),
    waters: pipeNumbers.map((pipe) => gauges[count + pipe] ?? 0),
    tanks: [first, second],
  };
}

/** Which pipe somebody pushes right now, if any. */
export function readPushed(pawn: Pawn): number | undefined {
  const [, pushed = 0] = pawn.ride?.marks ?? [];
  return pushed > 0 ? pushed - 1 : undefined;
}

/** Whether a jet of water carries somebody away. */
export function isWashed(pawn: Pawn): boolean {
  return pawn.ride?.marks[2] === 1;
}

/** Where a pipe points to, with a length of 1. */
export function directionOf(swing: number): { x: number; z: number } {
  const angle = swing * widestSwing;
  return { x: sineOf(angle), z: cosineOf(angle) };
}

/** -1 or 1 if the open end rests in a drain, otherwise 0. */
export function dockOf(swing: number): -1 | 0 | 1 {
  if (Math.abs(swing) < pipeBurst.dockedFrom) return 0;
  return swing < 0 ? -1 : 1;
}

export function isRunningOut(water: number): boolean {
  return water >= 0.5;
}

/** What pages have to know. Everything else follows from the pawns. */
export interface PipeBurstDetails {
  /**
   * Into which pipes the water falls, one after the other. Only the next one is
   * known, and everybody can see it: the spout points there.
   */
  readonly stops: readonly number[];
}

/** Where the spout is, with fractions while it travels. */
export function findSpout(
  { stops }: PipeBurstDetails,
  step: number,
): { place: number; pipe: number | undefined; next: number | undefined } {
  const { startsAt, staySeconds, travelSeconds } = pipeBurst;
  const seconds = Math.max(0, step / stepsPerSecond - startsAt);
  const turn = staySeconds + travelSeconds;
  const number = Math.min(Math.floor(seconds / turn), stops.length - 1);
  const pipe = stops[number] ?? 1;
  const next = stops[number + 1];
  // The last pipe has the water until the end.
  const stay = next === undefined ? Infinity : staySeconds;
  const travelled = Math.max(0, seconds - number * turn - stay);
  const share = Math.min(1, travelled / travelSeconds);
  const eased = share * share * (3 - 2 * share);
  const isFalling = step >= startsAt * stepsPerSecond && travelled === 0;
  return {
    place: pipe + ((next ?? pipe) - pipe) * eased,
    pipe: isFalling ? pipe : undefined,
    next,
  };
}

/** Where somebody touches a pipe. */
interface Contact {
  readonly pawn: number;
  readonly pipe: number;
  /** From the pipe to the pawn, with a length of 1. */
  readonly x: number;
  readonly z: number;
  readonly overlap: number;
  /** How far from the joint, from 0 to 1. */
  readonly lever: number;
  /** On which side of the pipe. */
  readonly side: number;
}

const touchDistance = pipeRadius + bodyRadius;
/** Whoever lands on a pipe slips off it, instead of jumping aside. */
const largestCorrection = 0.3;
/** In the middle of a jump, or below everything. */
const isOutOfReach = (pawn: Pawn) =>
  hasFallen(pawn) || pawn.y >= pipeBurst.pipeHeight;

function findContact(
  pawns: readonly Pawn[],
  position: number,
  pipe: number,
  swing: number,
): Contact | undefined {
  const pawn = pawns[position];
  const joint = joints[pipe];
  if (!pawn || !joint || isOutOfReach(pawn)) return undefined;
  const direction = directionOf(swing);
  const [fromJointX, fromJointZ] = [pawn.x - joint.x, pawn.z - joint.z];
  const along = fromJointX * direction.x + fromJointZ * direction.z;
  const nearest = Math.min(pipeLength, Math.max(0, along));
  const x = fromJointX - nearest * direction.x;
  const z = fromJointZ - nearest * direction.z;
  const distance = Math.sqrt(x * x + z * z);
  if (distance >= touchDistance) return undefined;
  const across = x * direction.z - z * direction.x;
  const side = across < 0 ? -1 : 1;
  return {
    pawn: position,
    pipe,
    // Exactly on top of it, one side is as good as the other.
    x: distance > 0 ? x / distance : side * direction.z,
    z: distance > 0 ? z / distance : -side * direction.x,
    overlap: touchDistance - distance,
    lever: nearest / pipeLength,
    side,
  };
}

/** How strongly somebody pushes a pipe, with the direction it swings to. */
function findPush(contact: Contact, pawn: Pawn, input: Input): number {
  if (pawn.staggerSteps > 0) return 0;
  const length = Math.sqrt(input.x * input.x + input.z * input.z);
  if (length === 0) return 0;
  // Only what goes right against the pipe counts.
  const against = -(input.x * contact.x + input.z * contact.z) / length;
  return against > 0.3 ? -contact.side * against * contact.lever : 0;
}

/** Moves everybody, the pipes, the water and the tanks by one step. */
export function moveInCellar(
  pawns: readonly Pawn[],
  inputs: readonly Input[],
  step: number,
  details: PipeBurstDetails,
): Pawn[] {
  const before = readNetwork(pawns);
  const isOver = step > pipeBurst.seconds * stepsPerSecond;
  const moved = movePawns(pawns, inputs, arena).map((pawn) => ({ ...pawn }));
  const pushed = moved.map(() => 0);

  const swings = before.swings.map((swing, pipe) => {
    if (isOver) return swing;
    let force = 0;
    moved.forEach((pawn, position) => {
      const contact = findContact(moved, position, pipe, swing);
      const input = inputs[position];
      const push = contact && input ? findPush(contact, pawn, input) : 0;
      force += push;
      if (push !== 0) pushed[position] = pipe + 1;
    });
    const isShooting =
      dockOf(swing) === 0 && isRunningOut(before.waters[pipe] ?? 0);
    const recoil = isShooting ? Math.sign(swing) * pipeBurst.recoil : 0;
    return swingBy(swing, force + recoil);
  });

  pushOut(moved, swings);
  const waters = runWater(before.waters, findSpout(details, step).pipe);
  const washed = moved.map((pawn) =>
    isOver ? false : washAway(pawn, swings, waters),
  );
  const tanks = isOver ? before.tanks : fillTanks(before.tanks, swings, waters);
  return moved.map((pawn, position) =>
    roundVehicle({
      ...pawn,
      ride: {
        gauges: position === 0 ? [...swings, ...waters, ...tanks] : [],
        marks: [
          packKeys(inputs[position] ?? idle),
          pushed[position] ?? 0,
          washed[position] ? 1 : 0,
        ],
      },
    }),
  );
}

function swingBy(swing: number, force: number): number {
  const { pushPace, pushWeight, holdForce, slidesFrom, slidePace } = pipeBurst;
  const needed = dockOf(swing) === 0 ? 0.02 : holdForce;
  if (Math.abs(force) < needed) {
    const isSliding = Math.abs(swing) >= slidesFrom;
    const goal = isSliding ? Math.sign(swing) : swing;
    return approach(swing, goal, slidePace / stepsPerSecond);
  }
  const pace = (pushPace * force) / (pushWeight + Math.abs(force));
  return Math.min(1, Math.max(-1, swing + pace / stepsPerSecond));
}

/** Changes the given pawns. */
function pushOut(pawns: Pawn[], swings: readonly number[]): void {
  // Twice, because whoever slips off one pipe may land on the next.
  for (let pass = 0; pass < 2; pass++) {
    for (const pipe of pipeNumbers) {
      for (const [position, pawn] of pawns.entries()) {
        const contact = findContact(pawns, position, pipe, swings[pipe] ?? 0);
        if (contact) keepOut(pawn, contact);
      }
    }
  }
}

function keepOut(pawn: Pawn, { x, z, overlap }: Contact): void {
  const way = Math.min(largestCorrection, overlap);
  const limitX = arena.halfWidth - bodyRadius;
  const limitZ = arena.halfDepth - bodyRadius;
  const { center } = arena;
  pawn.x = Math.min(limitX, Math.max(-limitX, pawn.x + x * way));
  pawn.z = Math.min(
    center.z + limitZ,
    Math.max(center.z - limitZ, pawn.z + z * way),
  );
  const inwards = pawn.velocityX * x + pawn.velocityZ * z;
  if (inwards >= 0) return;
  pawn.velocityX -= x * inwards;
  pawn.velocityZ -= z * inwards;
}

function runWater(
  waters: readonly number[],
  fedPipe: number | undefined,
): number[] {
  const pace = 0.5 / (pipeBurst.runSeconds * stepsPerSecond);
  return waters.map((water, pipe) => {
    if (pipe === fedPipe) return Math.min(1, water + pace);
    const left = water - pace;
    // Whatever has not reached the end trickles away.
    return left < 0.5 ? Math.max(0, Math.min(water, 0.5) - 3 * pace) : left;
  });
}

/** Whoever stands in front of an open end takes a bath. */
function washAway(
  pawn: Pawn,
  swings: readonly number[],
  waters: readonly number[],
): boolean {
  const { reach, halfWidth, speed, grip } = pipeBurst.jet;
  let isHit = false;
  joints.forEach((joint, pipe) => {
    const swing = swings[pipe] ?? 0;
    if (dockOf(swing) !== 0 || !isRunningOut(waters[pipe] ?? 0)) return;
    const { x, z } = directionOf(swing);
    const [fromX, fromZ] = [
      pawn.x - joint.x - pipeLength * x,
      pawn.z - joint.z - pipeLength * z,
    ];
    const along = fromX * x + fromZ * z;
    const across = Math.abs(fromX * z - fromZ * x);
    const isInJet = along > 0.1 && along < reach && across < halfWidth;
    if (!isInJet || hasFallen(pawn) || pawn.y > 1) return;
    const missing = speed - (pawn.velocityX * x + pawn.velocityZ * z);
    if (missing > 0) {
      pawn.velocityX += x * missing * grip;
      pawn.velocityZ += z * missing * grip;
    }
    isHit = true;
  });
  return isHit;
}

function fillTanks(
  tanks: Network["tanks"],
  swings: readonly number[],
  waters: readonly number[],
): [number, number] {
  const inflows = [0, 0];
  for (const pipe of pipeNumbers) {
    const dock = dockOf(swings[pipe] ?? 0);
    if (dock === 0 || !isRunningOut(waters[pipe] ?? 0)) continue;
    inflows[dock < 0 ? 0 : 1] = pipeBurst.tankInflow;
  }
  const fill = (tank: 0 | 1) => {
    const change = (inflows[tank] ?? 0) - tanks[tank] * pipeBurst.tankLeak;
    return Math.min(100, Math.max(0, tanks[tank] + change / stepsPerSecond));
  };
  return [fill(0), fill(1)];
}

/** Both teams in front of their own wall, everybody opposite somebody else. */
export function createPlumbers(figureCount: number): Pawn[] {
  const half = figureCount / 2;
  const space = 2;
  return Array.from({ length: figureCount }, (_, position) => {
    const side = position < half ? -1 : 1;
    const row = (position % half) - (half - 1) / 2;
    const pawn = createPawn(side * 5.6, arena.center.z + row * space);
    const gauges = position === 0 ? joints.map(() => 0) : [];
    const rest = position === 0 ? [...gauges, 0, 0] : [];
    return {
      ...pawn,
      facingX: -side,
      facingZ: 0,
      ride: { gauges: [...gauges, ...rest], marks: [4, 0, 0] },
    };
  });
}

export function createPipeBurstRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & { readonly details: PipeBurstDetails } {
  const half = figureCount / 2;
  const team = (from: number) =>
    Array.from({ length: half }, (_, index) => from + index);
  const stops = drawStops(random);
  let tanks: Network["tanks"] = [0, 0];
  let current = 0;
  let isOver = false;
  /** The current stop and the next one. */
  const findDetails = (): PipeBurstDetails => {
    const { startsAt, staySeconds, travelSeconds } = pipeBurst;
    const seconds = Math.max(0, current / stepsPerSecond - startsAt);
    const number = Math.floor(seconds / (staySeconds + travelSeconds));
    return { stops: stops.slice(0, number + 2) };
  };
  return {
    pawns: createPlumbers(figureCount),
    get details() {
      return findDetails();
    },
    step: (pawns, inputs, step) => {
      current = step;
      const moved = moveInCellar(pawns, inputs, step, findDetails());
      ({ tanks } = readNetwork(moved));
      isOver = step >= pipeBurst.seconds * stepsPerSecond;
      return moved;
    },
    get isOver() {
      return isOver;
    },
    rank() {
      const [first, second] = tanks;
      if (first === second) return [[...team(0), ...team(half)]];
      return first > second ? [team(0), team(half)] : [team(half), team(0)];
    },
  };
}

/**
 * Begins and ends in the middle. In between, the outer pipes take turns: each of
 * them is a bit easier to defend for the team on its side.
 */
function drawStops(random: Random): number[] {
  const pair = () => (random() < 0.5 ? [0, 2] : [2, 0]);
  return [1, ...pair(), 1, ...pair(), 1];
}
