// Rohrbruch: one huge pipe swings like the needle of a gauge, and it never stops
// gushing. The teams stand on both sides of it and push against each other. If it
// gets all the way over, the tank there gets a load of water, and whoever was
// pushed aside is washed away. The first full tank wins.
//
// Pushing is steady but weak. Whoever takes a run-up rams the pipe, and everybody
// who leans against the other side of it is thrown back. So one of a team should
// hold while the other one runs.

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
import { packKeys, roundVehicle } from "../vehicle.ts";
import { findGrowth } from "./field-size.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";
import { cosineOf, sineOf, sineOfTurns } from "./trigonometry.ts";

/** Every number of the rules. Lengths are in meters, times in seconds. */
export const pipeBurst = {
  pipeRadius: 0.6,
  /** From the middle to where the pipe lands, in radians. */
  widestSwing: 0.84,
  /**
   * How much water a tank gets, one time after the other. The sum is odd, so there
   * is always a winner, and the last one decides more than half of all rounds.
   */
  loads: [1, 1, 2, 2, 3],
  /** So much is a full tank: more than half of everything. */
  fullTank: 5,
  /**
   * How quickly the pipe gets faster, in half swings, if a whole team pushes at
   * its end and nobody else does.
   */
  pushStrength: 1.1,
  /** How quickly it loses its speed again. */
  drag: 3,
  /** How fast it is at once if one of two rams it with a full run-up. */
  ramStrength: 1.2,
  /** So long, somebody has to run for that, and so long at least to ram at all. */
  runUp: { full: 0.5, least: 0.2 },
  /** How fast whoever leans against the other side is thrown back. */
  knockSpeed: 7,
  knockSeconds: 0.4,
  /**
   * The water presses the pipe to the closer side. The longer nobody wins, the
   * more, so nobody stands there forever.
   */
  recoil: { first: 0.15, perSecond: 0.12 },
  /** From the third load on, it bucks to both sides, stronger every time. */
  bucking: { perLoad: 0.55, seconds: 1.3 },
  /** How long the pipe lies over a tank, and how long it swings back. */
  gushSeconds: 1.6,
  returnSeconds: 0.9,
  /** How far the losers fly, and how fast. */
  wash: { reach: 4.5, speed: 8, lift: 6, seconds: 0.9 },
  /** What comes out of the open end washes everybody to the back wall. */
  jet: { halfWidth: 0.7, speed: 4, aside: 7, lift: 4, seconds: 0.5 },
} as const;

const { pipeRadius, widestSwing } = pipeBurst;

/** Everything that is larger for six. */
export interface Cellar {
  /** Around it, the pipe swings. Its supply comes from the front. */
  readonly joint: { readonly x: 0; readonly z: number };
  /** From the joint to the open end. */
  readonly pipeLength: number;
  /** How far the water shoots out of it. */
  readonly jetReach: number;
  readonly arena: Arena & { readonly center: { x: number; z: number } };
  /** In the corners at the back. The one on the right belongs to the first team. */
  readonly tank: {
    readonly x: number;
    readonly z: number;
    readonly radius: number;
  };
}

const small = createCellar(1);
/** Everything around the joint grows alike, like a round floor. */
const large = createCellar(findGrowth(6).radius);

function createCellar(size: number): Cellar {
  const joint = { x: 0, z: 2.7 * size } as const;
  const tank = { x: 6.1 * size, z: -3.05 * size, radius: 1.15 };
  const [back, front] = [-3.3 * size, 3.35 * size];
  return {
    joint,
    pipeLength: 4.2 * size,
    jetReach: 3.2 * size,
    tank,
    arena: {
      center: { x: 0, z: (front + back) / 2 },
      halfWidth: 6 * size,
      halfDepth: (front - back) / 2,
      edge: "WALL",
      obstacles: [
        ...[-1, 1].map((side) => ({
          x: side * tank.x,
          z: tank.z,
          // It is round, and boxes are not.
          halfWidth: 0.9 * tank.radius,
          halfDepth: 0.9 * tank.radius,
          height: 4,
        })),
        // Nobody gets around the joint.
        {
          x: 0,
          z: joint.z + 2,
          halfWidth: pipeRadius,
          halfDepth: 2,
          height: 4,
        },
      ],
    },
  };
}

export function findCellar(figureCount: number): Cellar {
  return figureCount > 4 ? large : small;
}

/** What pages have to know. Everything else follows from the pawns. */
export interface PipeBurstDetails {
  /** Every time the pipe landed over a tank: when, and on which side. */
  readonly landings: readonly Landing[];
}

export interface Landing {
  readonly step: number;
  readonly side: -1 | 1;
  /** To which side it bucks first after that. Pure chance, so that it is fair. */
  readonly buck: -1 | 1;
}

/** The first pawn carries the pipe: -1 is all the way to the left, 1 right. */
export function readSwing(pawns: readonly Pawn[]): number {
  return pawns[0]?.ride?.gauges[0] ?? 0;
}

/** What somebody did or suffered. Each one counts down to 0. */
export interface Struggle {
  /** How long somebody has been running towards the pipe, in steps. */
  readonly runUp: number;
  readonly isPushing: boolean;
  /** Since a ram, and how strong it was, from 0 to 1. */
  readonly ramSteps: number;
  readonly ramStrength: number;
  /** Since being thrown back by one. */
  readonly knockSteps: number;
  /** Since being washed away. */
  readonly washSteps: number;
}

export function readStruggle(pawn: Pawn): Struggle {
  const [, runUp = 0, pushing = 0, ramSteps = 0, ram = 0, knock = 0, wash = 0] =
    pawn.ride?.marks ?? [];
  return {
    runUp,
    isPushing: pushing === 1,
    ramSteps,
    ramStrength: ram / 100,
    knockSteps: knock,
    washSteps: wash,
  };
}

function writeStruggle(input: Input, struggle: Struggle): number[] {
  return [
    packKeys(input),
    struggle.runUp,
    struggle.isPushing ? 1 : 0,
    struggle.ramSteps,
    Math.round(struggle.ramStrength * 100),
    struggle.knockSteps,
    struggle.washSteps,
  ];
}

/** Where the pipe points to, with a length of 1. In the middle, to the back. */
export function directionOf(swing: number): { x: number; z: number } {
  const angle = swing * widestSwing;
  return { x: sineOf(angle), z: -cosineOf(angle) };
}

/** Towards which side somebody pushes. Their tank is there. */
export function sideOf(position: number, figureCount: number): -1 | 1 {
  return position < figureCount / 2 ? 1 : -1;
}

export function loadOf(landing: number): number {
  return pipeBurst.loads[landing] ?? 0;
}

/** How much water the tank on this side has got until this step. */
export function countWater(
  { landings }: PipeBurstDetails,
  side: number,
  step = Infinity,
): number {
  let water = 0;
  landings.forEach((landing, index) => {
    if (landing.side === side && landing.step <= step) water += loadOf(index);
  });
  return water;
}

const stepsOf = (seconds: number) => Math.round(seconds * stepsPerSecond);
const gushSteps = stepsOf(pipeBurst.gushSeconds);
const returnSteps = stepsOf(pipeBurst.returnSeconds);
/** From here, `Struggle.ramSteps` counts down after a ram. */
export const ramSteps = stepsOf(0.4);

export interface Turn {
  /** Free while everybody may push it. */
  readonly state: "FREE" | "GUSHING" | "RETURNING";
  /** Since when, in steps. */
  readonly age: number;
  /** Where it landed the last time. */
  readonly side: -1 | 0 | 1;
  readonly buck: -1 | 0 | 1;
  /** How many loads have been decided. */
  readonly count: number;
}

/** What the pipe is doing in this step. */
export function findTurn({ landings }: PipeBurstDetails, step: number): Turn {
  const past = landings.filter((landing) => landing.step <= step);
  const last = past.at(-1);
  const count = past.length;
  if (!last) return { state: "FREE", age: step, side: 0, buck: 0, count };
  const { side, buck } = last;
  const age = step - last.step;
  // Over a full tank, it stays where it is.
  const isFull = countWater({ landings }, side, step) >= pipeBurst.fullTank;
  if (age < gushSteps || isFull)
    return { state: "GUSHING", age, side, buck, count };
  if (age < gushSteps + returnSteps) {
    return { state: "RETURNING", age: age - gushSteps, side, buck, count };
  }
  return {
    state: "FREE",
    age: age - gushSteps - returnSteps,
    side,
    buck,
    count,
  };
}

/** Where somebody touches the pipe. */
interface Contact {
  /** From the pipe to the pawn, with a length of 1. */
  readonly x: number;
  readonly z: number;
  readonly distance: number;
  /** How far from the joint, from 0 to 1. */
  readonly lever: number;
  /** On which side of the pipe. */
  readonly side: -1 | 1;
}

function measureContact(pawn: Pawn, swing: number, cellar: Cellar): Contact {
  const { joint, pipeLength } = cellar;
  const direction = directionOf(swing);
  const [fromJointX, fromJointZ] = [pawn.x - joint.x, pawn.z - joint.z];
  const along = fromJointX * direction.x + fromJointZ * direction.z;
  const nearest = Math.min(pipeLength, Math.max(0, along));
  const x = fromJointX - nearest * direction.x;
  const z = fromJointZ - nearest * direction.z;
  const distance = Math.sqrt(x * x + z * z);
  const side = x * direction.z - z * direction.x > 0 ? -1 : 1;
  return {
    // Exactly on top of it, one side is as good as the other.
    x: distance > 0 ? x / distance : -side * direction.z,
    z: distance > 0 ? z / distance : side * direction.x,
    distance,
    lever: nearest / pipeLength,
    side,
  };
}

const touchDistance = pipeRadius + bodyRadius;
/** Whoever leans against it stands right next to it, but rounding is not exact. */
const leaningDistance = touchDistance + 0.12;

/** Where somebody stands who pushes there, or so many meters away from it. */
export function placeAtPipe(
  swing: number,
  lever: number,
  /** Towards which side they push. */
  side: number,
  { joint, pipeLength }: Cellar,
  distance = 0,
): { x: number; z: number } {
  const { x, z } = directionOf(swing);
  const away = side * (touchDistance + distance);
  return {
    x: joint.x + lever * pipeLength * x + away * z,
    z: joint.z + lever * pipeLength * z - away * x,
  };
}

/** Even next to the joint, somebody still helps a bit. */
const strengthAt = (lever: number) => 0.35 + 0.65 * lever;

/** Moves everybody and the pipe by one step. */
export function moveInCellar(
  pawns: readonly Pawn[],
  inputs: readonly Input[],
  step: number,
  details: PipeBurstDetails,
): Pawn[] {
  const cellar = findCellar(pawns.length);
  const half = pawns.length / 2;
  const [swing = 0, speed = 0] = pawns[0]?.ride?.gauges ?? [];
  const turn = findTurn(details, step);
  const moved = movePawns(pawns, inputs, cellar.arena).map((pawn) => ({
    ...pawn,
  }));
  const struggles = moved.map((pawn, position): Struggle => {
    const before = readStruggle(pawns[position] ?? pawn);
    return {
      runUp: findRunUp(before.runUp, pawn, swing, inputs[position], cellar),
      isPushing: false,
      ramSteps: Math.max(0, before.ramSteps - 1),
      ramStrength: before.ramStrength,
      knockSteps: Math.max(0, before.knockSteps - 1),
      washSteps: Math.max(0, before.washSteps - 1),
    };
  });

  const contacts = moved.map((pawn) => measureContact(pawn, swing, cellar));
  let push = 0;
  let kick = 0;
  const rams: number[] = [0, 0];
  contacts.forEach((contact, position) => {
    const [pawn, input] = [moved[position], inputs[position]];
    const struggle = struggles[position];
    if (!pawn || !input || !struggle) return;
    if (contact.distance > leaningDistance || pawn.staggerSteps > 0) return;
    const against = findPush(contact, input);
    if (against === 0) return;
    const strength =
      (-contact.side * against * strengthAt(contact.lever)) / half;
    push += strength;
    const { full, least } = pipeBurst.runUp;
    const isRam = struggle.runUp >= least * stepsPerSecond;
    const share = Math.min(1, struggle.runUp / (full * stepsPerSecond));
    struggles[position] = {
      ...struggle,
      isPushing: true,
      runUp: 0,
      ...(isRam && { ramSteps, ramStrength: share }),
    };
    if (!isRam) return;
    kick += 2 * strength * share;
    const team = contact.side < 0 ? 0 : 1;
    rams[team] = Math.max(rams[team] ?? 0, share);
  });

  const [nextSwing, nextSpeed] = swingOn(turn, swing, speed, push, kick);
  // Whoever leans against the other side feels it, unless both rammed at once.
  contacts.forEach((contact, position) => {
    const [pawn, struggle] = [moved[position], struggles[position]];
    if (!pawn || !struggle || contact.distance > leaningDistance) return;
    const mine = rams[contact.side < 0 ? 0 : 1] ?? 0;
    const theirs = rams[contact.side < 0 ? 1 : 0] ?? 0;
    const strength = theirs - mine;
    if (strength <= 0.2 || turn.state !== "FREE") return;
    pawn.velocityX = contact.x * pipeBurst.knockSpeed * strength;
    pawn.velocityZ = contact.z * pipeBurst.knockSpeed * strength;
    pawn.staggerSteps = stepsOf(pipeBurst.knockSeconds * strength);
    struggles[position] = {
      ...struggle,
      runUp: 0,
      knockSteps: pawn.staggerSteps,
    };
  });

  moved.forEach((pawn, position) => {
    const struggle = struggles[position];
    if (!struggle) return;
    const goal = sideOf(position, pawns.length);
    if (washAway(pawn, nextSwing, turn, cellar, goal)) {
      struggles[position] = {
        ...struggle,
        runUp: 0,
        washSteps: stepsOf(pipeBurst.wash.seconds),
      };
    }
    if (struggles[position]?.isPushing) holdOn(pawn, swing, nextSwing, cellar);
    for (let pass = 0; pass < 2; pass++) keepOut(pawn, nextSwing, cellar);
  });
  return moved.map((pawn, position) =>
    roundVehicle({
      ...pawn,
      ride: {
        gauges: position === 0 ? [nextSwing, nextSpeed] : [],
        marks: writeStruggle(
          inputs[position] ?? idle,
          struggles[position] ?? readStruggle(pawn),
        ),
      },
    }),
  );
}

/** How many steps somebody has been running towards the pipe. */
function findRunUp(
  before: number,
  pawn: Pawn,
  swing: number,
  input: Input | undefined,
  cellar: Cellar,
): number {
  const contact = measureContact(pawn, swing, cellar);
  const approach = -(pawn.velocityX * contact.x + pawn.velocityZ * contact.z);
  // A pawn that already touches the pipe has just lost its speed.
  const isThere = contact.distance <= leaningDistance;
  if (!input || findPush(contact, input) === 0 || pawn.staggerSteps > 0)
    return 0;
  if (isThere) return before;
  const most = pipeBurst.runUp.full * stepsPerSecond;
  return approach > 3 ? Math.min(most, before + 1) : before;
}

/** How much of somebody's strength goes against the pipe, from 0 to 1. */
function findPush(contact: Contact, input: Input): number {
  const length = Math.sqrt(input.x * input.x + input.z * input.z);
  if (length === 0) return 0;
  const against = -(input.x * contact.x + input.z * contact.z) / length;
  // Diagonal keys are as good as straight ones, because the pipe is at an angle.
  return against > 0.35 ? Math.min(1, against * 1.3) : 0;
}

function swingOn(
  turn: Turn,
  swing: number,
  speed: number,
  push: number,
  kick: number,
): [swing: number, speed: number] {
  if (turn.state === "GUSHING") return [turn.side, 0];
  if (turn.state === "RETURNING") {
    const share = Math.min(1, (turn.age + 1) / returnSteps);
    return [turn.side * (1 - share * share * (3 - 2 * share)), 0];
  }
  // Only the server says whether it has really landed, so nobody turns it back.
  if (Math.abs(swing) >= 1) return [Math.sign(swing), 0];
  const { pushStrength, drag, ramStrength, recoil, bucking } = pipeBurst;
  const seconds = turn.age / stepsPerSecond;
  const wildness = Math.max(0, turn.count - 1) * bucking.perLoad;
  const buck = turn.buck * wildness * sineOfTurns(seconds / bucking.seconds);
  const change =
    push * pushStrength +
    swing * (recoil.first + recoil.perSecond * seconds) * drag +
    buck -
    speed * drag;
  const next = speed + change / stepsPerSecond + kick * ramStrength;
  const place = swing + next / stepsPerSecond;
  return [Math.min(1, Math.max(-1, place)), next];
}

/**
 * Whoever pushes something that is at an angle would slide along it, all the way
 * to the joint, where nobody has any strength. Hands do not slip that easily, so
 * they stay where they are on the pipe, wherever it swings.
 */
function holdOn(
  pawn: Pawn,
  before: number,
  now: number,
  { joint, pipeLength }: Cellar,
): void {
  const old = directionOf(before);
  const slip = pawn.velocityX * old.x + pawn.velocityZ * old.z;
  const along =
    (pawn.x - joint.x) * old.x +
    (pawn.z - joint.z) * old.z -
    slip / stepsPerSecond;
  const place = Math.min(pipeLength, Math.max(0.6, along));
  const side =
    (pawn.x - joint.x) * old.z - (pawn.z - joint.z) * old.x > 0 ? 1 : -1;
  const next = directionOf(now);
  pawn.velocityX -= old.x * slip;
  pawn.velocityZ -= old.z * slip;
  pawn.x = joint.x + place * next.x + side * touchDistance * next.z;
  pawn.z = joint.z + place * next.z - side * touchDistance * next.x;
}

/** Keeps somebody out of the pipe, which is too high to jump over. */
function keepOut(
  pawn: Pawn,
  swing: number,
  { arena, ...cellar }: Cellar,
): void {
  if (hasFallen(pawn)) return;
  const { x, z, distance } = measureContact(pawn, swing, { arena, ...cellar });
  const overlap = touchDistance - distance;
  if (overlap <= 0) return;
  const limitX = arena.halfWidth - bodyRadius;
  const limitZ = arena.halfDepth - bodyRadius;
  const { center } = arena;
  pawn.x = Math.min(limitX, Math.max(-limitX, pawn.x + x * overlap));
  pawn.z = Math.min(
    center.z + limitZ,
    Math.max(center.z - limitZ, pawn.z + z * overlap),
  );
  const inwards = pawn.velocityX * x + pawn.velocityZ * z;
  if (inwards >= 0) return;
  pawn.velocityX -= x * inwards;
  pawn.velocityZ -= z * inwards;
}

/** Whether somebody takes a bath, and where that carries them. */
function washAway(
  pawn: Pawn,
  swing: number,
  turn: Turn,
  cellar: Cellar,
  /** Towards which side they push. */
  goal: -1 | 1,
): boolean {
  if (hasFallen(pawn)) return false;
  const contact = measureContact(pawn, swing, cellar);
  const { wash, jet } = pipeBurst;
  if (turn.state === "GUSHING") {
    // The pipe bursts on the side of those who could not hold it.
    if (turn.age !== 1 || contact.side !== turn.side) return false;
    if (contact.distance > wash.reach) return false;
    pawn.velocityX = contact.x * wash.speed;
    pawn.velocityZ = contact.z * wash.speed;
    pawn.velocityY = wash.lift;
    pawn.y += wash.lift / stepsPerSecond;
    pawn.staggerSteps = stepsOf(wash.seconds);
    return true;
  }
  const { x, z } = directionOf(swing);
  const [fromX, fromZ] = [
    pawn.x - cellar.joint.x - cellar.pipeLength * x,
    pawn.z - cellar.joint.z - cellar.pipeLength * z,
  ];
  const along = fromX * x + fromZ * z;
  const across = fromX * z - fromZ * x;
  if (along < 0.1 || along > cellar.jetReach) return false;
  if (Math.abs(across) > jet.halfWidth) return false;
  // Back to where they came from, so nobody ever gets across.
  pawn.velocityX = x * jet.speed + z * goal * jet.aside;
  pawn.velocityZ = z * jet.speed - x * goal * jet.aside;
  pawn.velocityY = jet.lift;
  pawn.y += jet.lift / stepsPerSecond;
  pawn.staggerSteps = stepsOf(jet.seconds);
  return true;
}

/** Everybody on their own side of the pipe, opposite somebody else. */
export function createPlumbers(figureCount: number): Pawn[] {
  const half = figureCount / 2;
  const { arena, joint, pipeLength } = findCellar(figureCount);
  return Array.from({ length: figureCount }, (_, position) => {
    const side = sideOf(position, figureCount);
    const share = 0.92 - (position % half) * (half > 2 ? 0.26 : 0.38);
    const pawn = createPawn(
      -side * (arena.halfWidth - 2.1),
      joint.z - share * pipeLength,
    );
    return {
      ...pawn,
      facingX: side,
      facingZ: 0,
      ride: {
        gauges: position === 0 ? [0, 0] : [],
        marks: [packKeys(idle), 0, 0, 0, 0, 0, 0],
      },
    };
  });
}

export function createPipeBurstRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & {
  readonly details: PipeBurstDetails;
} {
  const half = figureCount / 2;
  const team = (from: number) =>
    Array.from({ length: half }, (_, index) => from + index);
  let details: PipeBurstDetails = { landings: [] };
  let swing = 0;
  let isOver = false;
  return {
    pawns: createPlumbers(figureCount),
    get details() {
      return details;
    },
    step: (pawns, inputs, step) => {
      const moved = moveInCellar(pawns, inputs, step, details);
      swing = readSwing(moved);
      const { state, count, side, age } = findTurn(details, step);
      const { fullTank } = pipeBurst;
      if (state === "FREE" && Math.abs(swing) >= 1 && !isOver) {
        const landing = {
          step: step + 1,
          side: swing < 0 ? -1 : 1,
          buck: random() < 0.5 ? -1 : 1,
        } as const;
        details = { landings: [...details.landings, landing] };
      }
      // Everybody wants to see the last load run in.
      const isFull = side !== 0 && countWater(details, side) >= fullTank;
      if (count > 0 && isFull && state === "GUSHING" && age >= gushSteps - 1) {
        isOver = true;
      }
      return moved;
    },
    get isOver() {
      return isOver;
    },
    rank() {
      const [first, second] = [1, -1].map((side) => countWater(details, side));
      // If the time is up, the pipe itself decides.
      const lead = (first ?? 0) - (second ?? 0) || swing;
      if (lead === 0) return [[...team(0), ...team(half)]];
      return lead > 0 ? [team(0), team(half)] : [team(half), team(0)];
    },
  };
}
