// Baumsäge: two at one saw with two handles, each team at a giant pumpkin of its
// own. Holding the key pulls the saw over to the own side. If both pull at once,
// the blade bends until it jams. Nobody gives a beat: a team that hands the saw
// over well gets faster and faster, and with that, handing over gets harder.
//
// With three, the last one stands on top of the pumpkin and jumps onto a wedge.
// Without that, the cut closes around the blade. But only a jump that lands
// while the saw turns helps, all others shake the blade.
//
// How a slow connection stays fair
//
// Two who hold on to the same saw have to see it in the same place. So this game
// is shown like one with vehicles: at the moment of the own pawn, with a guess
// what the others do. The first pawn of a team carries everything about its saw.
// A bent blade takes some time until it jams, long enough for a page to learn
// that the partner has let go.

import {
  createPawn,
  idle,
  round,
  stepsPerSecond,
  type Input,
  type MovePawns,
  type Pawn,
  type Ride,
} from "../movement.ts";
import { approach, packKeys, unpackKeys } from "../vehicle.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";

/**
 * Every number of the rules. The blade goes from -1, all the way to the left, to
 * 1. Speeds are per step.
 */
export const crosscut = {
  /** After that, the deeper cut wins. */
  duration: 40 * stepsPerSecond,
  /** How fast a blade gets without any swing, and with all of it. */
  slowest: 0.13,
  fastest: 0.22,
  /** How quickly it gets there, and how quickly it stops without a pull. */
  acceleration: 0.055,
  friction: 0.03,
  /** So far the blade has to go in one pull to count as a whole one. */
  wholePull: 1.5,
  swing: {
    /** For taking over after a whole pull in the very moment it is over. */
    gain: 0.16,
    /** What every step costs in which the blade just lies there. */
    loss: 0.04,
    mostLoss: 0.2,
    /** For taking over before it was a whole one. */
    shortLoss: 0.12,
    /** For every step in which both pull. */
    fightLoss: 0.03,
  },
  /** With more swing than that, everybody expects the other one to be in time. */
  rhythm: 0.12,
  bend: {
    /** So many steps, both may pull at once until the blade jams. */
    steps: 7,
    /** What it costs to begin pulling against the other one. */
    jerk: 0.24,
    /** So many steps, it takes to become straight again. */
    recovery: 20,
  },
  /** How long it takes to get a jammed blade out again. */
  jamSteps: 34,
  /** How much deeper the cut gets by a single way from one side to the other. */
  cut: { pair: 0.018, trio: 0.021 },
  wedge: {
    /** How much a cut closes on the same way. */
    pinch: 0.085,
    /** How much slower a closed cut gets deeper. */
    drag: 0.68,
    /** What a good jump opens. */
    relief: 0.34,
    /** The blade has to be this far on one side when somebody lands. */
    turn: 0.75,
    /** Any other jump hits the blade: it bends, and the team loses its swing. */
    shake: 0.2,
    dent: 0.55,
  },
  jump: { speed: 9, gravity: 30 },
  /** In meters. The saw stays where it is, and the pumpkin comes up from below. */
  sawY: 1.05,
  pumpkinHeight: 1.1,
  stationX: 2.75,
  sawyerX: 1.9,
  /** A bit behind the saw, so that everybody can turn to the camera. */
  sawyerZ: -0.26,
} as const;

export const teamCount = 2;

export type Side = "LEFT" | "RIGHT";

/** Everything about the saw of a team. */
export interface Saw {
  /** From -1 at the one on the left to 1 at the one on the right. */
  readonly blade: number;
  readonly speed: number;
  /** From 0 to 1. Then the pumpkin falls apart. */
  readonly depth: number;
  /** How tightly the cut holds on to the blade, from 0 to 1. */
  readonly pinch: number;
  /** How well the team is doing, from 0 to 1. */
  readonly swing: number;
  /** How far the blade is bent. At 1, it jams. */
  readonly bend: number;
  /** How far it went since the last one took over. */
  readonly way: number;
  /** For so many more steps, nothing moves. */
  readonly jamSteps: number;
  /** Who pulled last. */
  readonly puller: Side;
  /** How long the blade has been lying there. */
  readonly restSteps: number;
  /** Whether both pull. */
  readonly isFight: boolean;
}

export interface CrosscutDetails {
  figureCount: number;
}

const fresh: Saw = {
  // The first pull belongs to the one on the left.
  blade: 1,
  speed: 0,
  depth: 0,
  pinch: 0,
  swing: 0,
  bend: 0,
  way: 2,
  jamSteps: 0,
  puller: "RIGHT",
  restSteps: 0,
  isFight: false,
};

/** The positions of a team, from left to right. */
export interface Crew {
  readonly left: number;
  /** Who stands on the pumpkin, if there are enough. */
  readonly top?: number;
  readonly right: number;
}

export function findCrew(team: number, figureCount: number): Crew {
  const size = figureCount / teamCount;
  const left = team * size;
  return {
    left,
    right: left + size - 1,
    ...(size > 2 && { top: left + 1 }),
  };
}

export function teamOf(position: number, figureCount: number): 0 | 1 {
  return position < figureCount / teamCount ? 0 : 1;
}

export function readSaw(pawns: readonly Pawn[], crew: Crew): Saw {
  const marks = pawns[crew.left]?.ride?.marks.slice(ownMarks) ?? [];
  const [blade = 1, speed = 0, depth = 0, pinch = 0, swing = 0] = marks;
  const [bend = 0, way = 0, jamSteps = 0, puller = 1] = marks.slice(5);
  const [restSteps = 0, fight = 0] = marks.slice(9);
  return {
    blade,
    speed,
    depth,
    pinch,
    swing,
    bend,
    way,
    jamSteps,
    puller: puller === 0 ? "LEFT" : "RIGHT",
    restSteps,
    isFight: fight === 1,
  };
}

/** A cut only gets deeper by a thousandth in one step. */
function roundFinely(value: number): number {
  return Math.round(value * 100_000) / 100_000 + 0;
}

/** The keys and the hint, which everybody has. */
const ownMarks = 2;

/**
 * All of it goes into the marks, although most of these numbers are quantities.
 * Gauges glide to where they should be for a third of a second, and by then the
 * pull is over. Whoever has to take over needs to see where the blade really is.
 */
function writeSaw(saw: Saw, own: readonly number[]): Ride {
  const { blade, speed, depth, pinch, swing, bend, way } = saw;
  return {
    gauges: [],
    marks: [
      ...own,
      ...[blade, speed, depth, pinch, swing, bend, way].map(roundFinely),
      saw.jamSteps,
      saw.puller === "LEFT" ? 0 : 1,
      // Nobody needs to know it any longer than that.
      Math.min(99, saw.restSteps),
      saw.isFight ? 1 : 0,
    ],
  };
}

/** Who has to pull now, or who already does. */
export function findTurn({ blade, speed, puller }: Saw): Side {
  if (Math.abs(blade) < 1 && speed !== 0) return puller;
  // Whoever has it further away, also if it got stuck somewhere in the middle.
  return blade >= 0 ? "LEFT" : "RIGHT";
}

/** How high whoever is on top of the pumpkin stands. */
export function findTop(depth: number): number {
  return crosscut.sawY + depth * crosscut.pumpkinHeight;
}

/** How far somebody is above the pumpkin they stand on. */
export function readJump({ ride }: Pawn): number {
  return ride?.gauges[0] ?? 0;
}

/** There is only one thing to do, so every key of the game does it. */
export function isHolding({ jump, shove }: Input): boolean {
  return jump || shove;
}

/** What is to be expected from somebody at the saw. */
const hints = { none: 0, letsGo: 1, takesOver: 2 } as const;

/**
 * The best guess what somebody does next: the same as before, except that nobody
 * holds on to a saw that is already on their side. In a team that has found its
 * rhythm, the other one takes over then. Without that guess, a page with a slow
 * connection would show every pull too late, and its team would saw slower.
 */
export function guessInput({ ride }: Pawn): Input {
  const [keys = 4, hint] = ride?.marks ?? [];
  if (hint === hints.letsGo) return idle;
  return hint === hints.takesOver ? { ...idle, jump: true } : unpackKeys(keys);
}

function findHint({ blade, swing, jamSteps }: Saw, own: number): number {
  if (blade * own >= 1) return hints.letsGo;
  const isInRhythm = swing > crosscut.rhythm && jamSteps === 0;
  return blade * own <= -1 && isInRhythm ? hints.takesOver : hints.none;
}

export function createCrosscutPawns(figureCount: number): Pawn[] {
  const pawns = Array.from({ length: figureCount }, () => createPawn(0, 0));
  for (let team = 0; team < teamCount; team++) {
    const crew = findCrew(team, figureCount);
    const x = (team === 0 ? -1 : 1) * crosscut.stationX;
    const place = (position: number, away: number, facingX: number) => {
      const pawn = createPawn(x + away, facingX === 0 ? 0 : crosscut.sawyerZ);
      pawns[position] = {
        ...pawn,
        facingX,
        facingZ: facingX === 0 ? 1 : 0,
        ride: { gauges: [], marks: [packKeys(idle), 0] },
      };
    };
    place(crew.right, crosscut.sawyerX, -1);
    if (crew.top !== undefined) place(crew.top, 0, 0);
    place(crew.left, -crosscut.sawyerX, 1);
  }
  return writeTeams(pawns, [fresh, fresh]);
}

function writeTeams(pawns: readonly Pawn[], saws: readonly Saw[]): Pawn[] {
  const written = [...pawns];
  saws.forEach((saw, team) => {
    const crew = findCrew(team, pawns.length);
    const first = pawns[crew.left];
    if (!first) return;
    const own = first.ride?.marks.slice(0, ownMarks) ?? [];
    written[crew.left] = { ...first, ride: writeSaw(saw, own) };
    const top = crew.top === undefined ? undefined : pawns[crew.top];
    if (crew.top === undefined || !top) return;
    written[crew.top] = {
      ...top,
      y: round(findTop(saw.depth) + readJump(top)),
    };
  });
  return written;
}

/** Nobody walks. Everything follows from the pawns, so pages run it as well. */
export const moveAtSaw: MovePawns = (pawns, inputs) => {
  const moved = [...pawns];
  const saws = [0, 1].map((team) => {
    const crew = findCrew(team, pawns.length);
    let saw = readSaw(pawns, crew);
    const pulls = [crew.left, crew.right].map((position) =>
      isHolding(inputs[position] ?? idle),
    ) as [boolean, boolean];
    if (saw.depth < 1) saw = pull(saw, pulls, crew.top !== undefined);
    [crew.left, crew.right].forEach((position, side) => {
      const pawn = pawns[position];
      if (!pawn) return;
      const hint = findHint(saw, side === 0 ? -1 : 1);
      const marks = [packKeys(inputs[position] ?? idle), hint];
      moved[position] = { ...pawn, ride: { gauges: [], marks } };
    });
    const top = crew.top === undefined ? undefined : pawns[crew.top];
    if (crew.top === undefined || !top) return saw;
    const input = inputs[crew.top] ?? idle;
    const { pawn, isLanding } = jump(top, input);
    moved[crew.top] = pawn;
    return isLanding && saw.depth < 1 ? hitWedge(saw) : saw;
  });
  return writeTeams(moved, saws);
};

function pull(
  saw: Saw,
  [isLeft, isRight]: readonly [boolean, boolean],
  hasWedge: boolean,
): Saw {
  const { swing: swings, bend: bends } = crosscut;
  const isFight = isLeft && isRight;
  if (saw.jamSteps > 0) {
    const left = saw.jamSteps - 1;
    const bend = left > 0 ? 1 : 0;
    return { ...saw, speed: 0, bend, jamSteps: left, isFight };
  }
  if (isFight) {
    const jerk = saw.isFight ? 0 : bends.jerk;
    const swing = Math.max(0, saw.swing - swings.fightLoss);
    const next = bendBlade({ ...saw, swing, isFight }, jerk + 1 / bends.steps);
    return next.jamSteps > 0 ? next : move(next, 0, hasWedge);
  }
  const bend = Math.max(0, saw.bend - 1 / bends.recovery);
  if (!isLeft && !isRight) return move({ ...saw, bend, isFight }, 0, hasWedge);
  const puller: Side = isLeft ? "LEFT" : "RIGHT";
  const now = { ...saw, isFight };
  const next = puller === saw.puller ? now : takeOver(now, puller);
  return move({ ...next, bend }, isLeft ? -1 : 1, hasWedge);
}

function bendBlade(saw: Saw, change: number): Saw {
  const bend = saw.bend + change;
  // Rounding must not grant another step.
  if (bend < 0.999) return { ...saw, bend };
  const { jamSteps } = crosscut;
  return { ...saw, speed: 0, bend: 1, swing: 0, jamSteps, way: 0 };
}

/** Good handovers make a team faster, everything else makes it slower. */
function takeOver(saw: Saw, puller: Side): Saw {
  const { gain, loss, mostLoss, shortLoss } = crosscut.swing;
  let change = Math.max(-mostLoss, gain - loss * saw.restSteps);
  if (saw.way < crosscut.wholePull) change = -shortLoss;
  const swing = Math.min(1, Math.max(0, saw.swing + change));
  return { ...saw, puller, swing, way: 0 };
}

function move(saw: Saw, direction: number, hasWedge: boolean): Saw {
  const { slowest, fastest, acceleration, friction, cut, wedge } = crosscut;
  const top = slowest + (fastest - slowest) * saw.swing;
  const speed =
    direction === 0
      ? approach(saw.speed, 0, friction)
      : approach(saw.speed, direction * top, acceleration);
  const blade = Math.min(1, Math.max(-1, saw.blade + speed));
  const way = Math.abs(blade - saw.blade);
  const share = (hasWedge ? cut.trio : cut.pair) / 2;
  const drag = hasWedge ? 1 - wedge.drag * saw.pinch : 1;
  return {
    ...saw,
    blade,
    speed: Math.abs(blade) >= 1 ? 0 : speed,
    depth: Math.min(1, saw.depth + way * share * drag),
    pinch: hasWedge ? Math.min(1, saw.pinch + (way / 2) * wedge.pinch) : 0,
    way: saw.way + way,
    restSteps: way > 0 ? 0 : saw.restSteps + 1,
  };
}

function hitWedge(saw: Saw): Saw {
  const { relief, turn, shake, dent } = crosscut.wedge;
  if (isTurning(saw, turn)) {
    return { ...saw, pinch: Math.max(0, saw.pinch - relief) };
  }
  return bendBlade({ ...saw, swing: Math.max(0, saw.swing - shake) }, dent);
}

/** Only while the blade is close to one side, the wedge can go in. */
export function isTurning(
  { blade, jamSteps }: Saw,
  turn: number = crosscut.wedge.turn,
): boolean {
  return Math.abs(blade) >= turn || jamSteps > 0;
}

function jump(pawn: Pawn, input: Input): { pawn: Pawn; isLanding: boolean } {
  const { speed, gravity } = crosscut.jump;
  const height = readJump(pawn);
  const isUp = height > 0 || pawn.velocityY > 0;
  const starts = !isUp && isHolding(input);
  const before = starts ? speed : isUp ? pawn.velocityY : 0;
  const velocityY = starts || isUp ? before - gravity / stepsPerSecond : 0;
  const next = round(Math.max(0, height + velocityY / stepsPerSecond));
  const isLanding = isUp && next === 0;
  const marks = [packKeys(input), 0];
  return {
    pawn: {
      ...pawn,
      velocityY: isLanding ? 0 : round(velocityY),
      ride: { gauges: [next], marks },
    },
    isLanding,
  };
}

export function createCrosscutRules({
  figureCount,
}: MinigameStart): MinigameRules & { readonly details: CrosscutDetails } {
  if (figureCount % teamCount !== 0 || figureCount < 4) {
    throw new RangeError("Every saw needs two, and both teams equally many");
  }
  const crews = [0, 1].map((team) => findCrew(team, figureCount));
  let depths: readonly number[] = [0, 0];
  let isOver = false;
  return {
    pawns: createCrosscutPawns(figureCount),
    details: { figureCount },
    step(pawns, inputs, step) {
      if (isOver) return [...pawns];
      const moved = moveAtSaw(pawns, inputs, step);
      depths = crews.map((crew) => readSaw(moved, crew).depth);
      isOver = Math.max(...depths) >= 1 || step >= crosscut.duration;
      return moved;
    },
    get isOver() {
      return isOver;
    },
    rank() {
      const everybody = Array.from({ length: figureCount }, (_, at) => at);
      const [first, second] = [0, 1].map((team) =>
        everybody.filter((position) => teamOf(position, figureCount) === team),
      ) as [number[], number[]];
      const [left = 0, right = 0] = depths;
      if (left === right) return [everybody];
      return left > right ? [first, second] : [second, first];
    },
  };
}
