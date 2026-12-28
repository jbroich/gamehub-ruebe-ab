import { type Bone, Group, MathUtils, Vector3 } from "three";
import {
  countWalkedSteps,
  findGateStep,
  findNextGate,
  findPlace,
  isHalting,
  mole,
  readSafe,
  type Side,
} from "../../../shared/minigames/mole.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import {
  creakSteps,
  type MoleWatch,
  spotSteps,
  type Stage,
} from "../../minigames/mole/mole-watch.ts";
import type { Moment } from "../../minigames/moment.ts";
import type { Action } from "../figures/animation.ts";
import type { Figure } from "../figures/figure.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, layDown, type Thing } from "../ink/parts.ts";
import { chip, cloud, Debris } from "../minigame/debris.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { hidePiece, Pieces } from "../minigame/pieces.ts";
import { createBall, createDisc } from "../shapes/geometries.ts";
import { Disguise } from "./disguise.ts";
import { plankWidth, safeZ, walkingSpeed, wheelRadius } from "./measures.ts";
import { type GateState, Planks, Track } from "./planks.ts";
import { Ropes } from "./ropes.ts";
import { Safe, safeWidth } from "./safe.ts";
import { buildDarkness, Tunnel } from "./tunnel.ts";

export const fieldOfView = 34;

/** What somebody does who pulls to one side, in radians and in meters. */
const pulling = { tilt: 0.27, turn: 0.55, step: 0.17 };
/** So much of it is left for two who pull towards each other. */
const cramped = 0.25;
/** How far the safe tips over at full speed, and how high that lifts it. */
const tipping = { roll: 0.13, lift: 0.42 };
/** How far somebody turns to the side to point at somebody. */
const accusingAngle = 1.05;
/** So long, a crash shakes everybody who carries. */
const shakenSeconds = 0.4;
/** Around the hole, the outer ones step forward to see everybody. */
const circleDepth = 0.55;
/** How deep somebody sinks into the ground who has been caught. */
const sinking = 0.62;
/** Once everybody knows it, the earth opens up. */
const eruptionSeconds = 0.3;

/** Maulwurf: a tunnel below the bank, a safe, and somebody who wants it to fall. */
export function buildMoleScenery(watch: MoleWatch): BuildScenery {
  return (workshop) => createScenery(workshop, watch);
}

function createScenery(
  { baker, materials, camera, cast }: Workshop,
  watch: MoleWatch,
): Scenery {
  const figureCount = cast.length;
  const reach = findPlace(figureCount - 1, figureCount);
  const background = new Group();
  buildDarkness(background);
  const pieces = new Pieces();
  const tunnel = new Tunnel(pieces);
  const planks = new Planks(pieces, mole.gateCount);
  const track = new Track(pieces, safeWidth);
  const safe = new Safe(pieces);
  const ropes = new Ropes(pieces, cast);
  const disguises = cast.map((name) => new Disguise(pieces, name));
  const spot = pieces.add(buildSpot);
  const heaps = cast.map(() => pieces.add(buildHeap));
  const splinters = new Debris(pieces, {
    shapes: [chip(0.34, 0.09, "#d29a52"), chip(0.2, 0.07, "#8d5a2b")],
    count: 18,
    life: 1.1,
    gravity: 9,
  });
  const dust = new Debris(pieces, {
    shapes: [cloud(0.2, "#c9ab86")],
    count: 8,
    life: 0.8,
    gravity: -0.6,
    size: [0.5, 1.7],
    spin: 0.1,
  });
  const dirt = new Debris(pieces, {
    shapes: [chip(0.24, 0.2, "#a5764c"), chip(0.16, 0.14, "#6b4a34")],
    count: 32,
    life: 1.2,
    gravity: 9,
  });
  pieces.bake(baker, materials);

  let time = 0;
  /** How long the current frame lasts. */
  let frame = 0;
  let hasSafe = true;
  /** Since everybody knows who it was, in seconds. */
  let revealedFor = 0;
  /** How many gates have already thrown splinters. */
  let shownGates: number | undefined;
  let distance = 0;

  /** How far they have walked. They stop where the safe is gone. */
  function findDistance(moment: Moment): number {
    const { accusingAt, verdict } = watch.details;
    const last =
      accusingAt === undefined
        ? (verdict?.step ?? Infinity)
        : accusingAt - mole.shockSteps;
    const step = moment.phase === "EXPLAINING" ? 0 : moment.step;
    return walkedAt(Math.min(step, last));
  }

  function listGates(moment: Moment): (GateState | undefined)[] {
    const passed = watch.findGates(moment);
    const crack = watch.findCrack(moment);
    const isChoosing = watch.isChoosing(moment);
    const isGone = watch.isSafeGone(moment);
    const creak = watch.findCreak(moment);
    const next = findNextGate(moment.step) - 1;
    const load = readSafe(moment.pawns).x < 0 ? -1 : 1;
    return Array.from({ length: mole.gateCount }, (_, gate) => {
      // Nobody goes any further once the safe is gone.
      if (isGone && gate >= passed.length) return undefined;
      const { rotten = 0, isCrash = false } = passed[gate] ?? {};
      const isNext = isChoosing && gate === passed.length;
      const known = isNext && crack?.gate === gate ? crack.side : 0;
      return {
        z: walkedAt(findGateStep(gate)) - distance + safeZ,
        broken: isCrash ? rotten : 0,
        // Whatever held shows everybody afterwards which side it would have been.
        rotten: known || rotten,
        isUnknown: known === 0 && gate >= passed.length,
        load,
        bend: gate === next ? creak : 0,
      };
    });
  }

  function burst(
    moment: Moment,
    gates: readonly (GateState | undefined)[],
  ): void {
    const passed = watch.findGates(moment);
    // Whoever opens the page later has missed it.
    shownGates ??= passed.length;
    for (const [index, { rotten, isCrash }] of passed.entries()) {
      if (index < shownGates || !isCrash) continue;
      const x = (rotten * plankWidth) / 2;
      const z = gates[index]?.z ?? safeZ;
      splinters.burst([x, 0.15, z], 14, [0, 3.4, 1.2], 1.8);
      dust.burst([x, 0.2, z], 6, [0, 0.7, 0], 0.9);
      camera.shake(0.07);
    }
    shownGates = passed.length;
  }

  /** Since the last crash, in seconds. */
  function findCrashAge(moment: Moment): number {
    const crash = watch.findCrash(moment);
    if (!crash) return Infinity;
    return (moment.step - crash.step - creakSteps) / stepsPerSecond;
  }

  function showSafe(moment: Moment, stage: Stage, isCalm: boolean): void {
    const { x, speed } = readSafe(moment.pawns);
    const age = findCrashAge(moment);
    const crashes = watch.countCrashes(moment);
    const isGone = watch.isSafeGone(moment);
    const fallen = Number.isFinite(age) ? age : 9;
    const creak = watch.findCreak(moment);
    const shiver = isCalm ? 0 : 0.012 * creak * Math.sin(time * 47);
    // It drops into the hole until they pull it out again, or it falls and falls.
    const drop = 0.42 * holeDepthAt(age);
    const isDown = stage === "OVER" || stage === "SUSPENSE";
    hasSafe = !isGone && !isDown;
    const y = wheelRadius + 0.02;
    const tip = speed / mole.speed;
    safe.show({
      x,
      y: isGone
        ? y - 6 * fallen * fallen
        : y - drop - 0.09 * creak + Math.abs(tip) * tipping.roll * tipping.lift,
      roll: isGone ? 0.5 * fallen : shiver - tip * tipping.roll - drop * 0.3,
      crashes,
    });
  }

  function findAction(position: number, moment: Moment, stage: Stage): Action {
    if (stage === "OVER") {
      const verdict = watch.findVerdict(moment);
      const isMole = watch.isMole(position, moment);
      return verdict?.hasCrewWon === isMole ? "SULK" : "CHEER";
    }
    const isPointing = watch.findAccused(position, moment) >= 0;
    if (stage === "ACCUSING" || stage === "SUSPENSE") {
      return isPointing ? "ACCUSE" : "STAND";
    }
    if (findCrashAge(moment) < shakenSeconds) return "STAGGER";
    return stage === "SHOCKED" ? "STAND" : "HEAVE";
  }

  function pose(figure: Figure, position: number, moment: Moment): void {
    const pawn = moment.pawns[position];
    if (!pawn) return;
    const stage = watch.findStage(moment);
    const outside = Math.abs(findPlace(position, figureCount)) / reach;
    const z = hasSafe ? 0 : circleDepth * (outside * 2 - 1);
    const isMole = watch.isMole(position, moment);
    const y = isMole ? riseOf(watch.findVerdict(moment)?.hasCrewWon) : 0;
    const pull = watch.findPull(position, moment);
    const effort = pull * findRoom(position, pull, moment);
    const { position: place } = figure;
    // The ring below somebody stays where the rules have them.
    const x = MathUtils.damp(
      place.x - pawn.x,
      effort * pulling.step,
      12,
      Math.abs(place.x - pawn.x) > 1 ? Infinity : frame,
    );
    place.set(pawn.x + x, y, MathUtils.damp(place.z, z, 6, frame));
    const accused = watch.findAccused(position, moment);
    const target = moment.pawns[accused];
    const side = target ? Math.sign(target.x - pawn.x) : 0;
    const isPointing = stage === "ACCUSING" || stage === "SUSPENSE";
    figure.heading = isPointing ? side * accusingAngle : pull * pulling.turn;
    const isWalking = moment.phase === "PLAYING" && hasSafe;
    figure.speed = isWalking && !isHalting(moment.step) ? walkingSpeed : 0;
    figure.course = 0;
    figure.object.rotation.order = "ZYX";
    figure.object.rotation.z = MathUtils.damp(
      figure.object.rotation.z,
      -effort * pulling.tilt,
      12,
      frame,
    );
    figure.perform(findAction(position, moment, stage));
  }

  /** How far somebody can lean over without lying in the arms of the next one. */
  function findRoom(position: number, pull: Side, moment: Moment): number {
    const next = position + pull;
    const half = figureCount / 2;
    const isSameSide = position < half === next < half;
    const isFacing = pull !== 0 && watch.findPull(next, moment) === -pull;
    return isSameSide && isFacing ? cramped : 1;
  }

  /** Where the ground is for a mole that everybody knows by now. */
  function riseOf(isCaught: boolean | undefined): number {
    const share = MathUtils.smoothstep(revealedFor, 0, eruptionSeconds);
    // Whoever got away stands on top of the heap, everybody else is stuck in it.
    return isCaught ? -sinking * share : 0.26 * share;
  }

  /** The lamp that nobody holds, on its way from one face to the next. */
  function findSuspect(moment: Moment): number {
    const turn = Math.floor(moment.step / spotSteps);
    // Not one after the other, or everybody would see where it ends.
    return (turn * (figureCount === 4 ? 3 : 5) + 1) % figureCount;
  }

  function showReveal(moment: Moment, stage: Stage, seconds: number): void {
    const wasHidden = revealedFor === 0;
    revealedFor = stage === "OVER" ? revealedFor + seconds : 0;
    const suspect = moment.pawns[findSuspect(moment)];
    if (stage === "SUSPENSE" && suspect) {
      spot.scale.setScalar(1);
      spot.position.set(suspect.x, 0, 0.1);
    } else hidePiece(spot);
    heaps.forEach((heap, position) => {
      const pawn = moment.pawns[position];
      const isMole = pawn !== undefined && watch.isMole(position, moment);
      const size = MathUtils.smoothstep(revealedFor, 0, eruptionSeconds);
      showHeap(heap, isMole ? pawn.x : null, size);
      if (!isMole || !wasHidden) return;
      dirt.burst([pawn.x, 0.2, 0.5], 16, [0, 4.2, 1], 2.2);
      dust.burst([pawn.x, 0.3, 0.7], 6, [0, 0.9, 0], 1.2);
      camera.shake(0.09);
    });
  }

  return {
    objects: [materials.createGroup(baker.bake(background)), pieces.object],
    framing: {
      center: new Vector3(0, 1, -1),
      extent: reach + 5,
      lineScale: figureCount > 4 ? 0.95 : 1.05,
    },

    shotFor(moment) {
      const far = reach * 1.5 + 5.85;
      const followed = readSafe(moment.pawns).x;
      const stage = watch.findStage(moment);
      if (moment.phase === "PLAYING" && stage === "ACCUSING") {
        return { ...lookAboveFaces(far, followed), pace: 3.4 };
      }
      if (moment.phase === "PLAYING" && stage === "SUSPENSE") {
        return { ...findShot(moment, far * 0.88, followed), pace: 1.3 };
      }
      const moles = watch.findVerdict(moment)?.moles;
      if (moles && moment.phase === "PLAYING") {
        const places = moles.map((at) => moment.pawns[at]?.x ?? 0);
        return { ...lookAtMoles(places, reach), pace: 7 };
      }
      return { ...findShot(moment, far, followed), pace: 2.6 };
    },

    direct(figure, position, moment) {
      pose(figure, position, moment);
      return true;
    },

    dress(figure, position, moment) {
      const stage = watch.findStage(moment);
      const isTied = hasSafe && stage !== "SHOCKED";
      const isPulling = watch.findPull(position, moment) !== 0;
      const side = findPlace(position, figureCount) < 0 ? -1 : 1;
      if (isTied) {
        const hook = safe.findHook(side);
        ropes.show(position, figure, hook, isPulling, frame);
      } else ropes.hide(position);
      const isMole = watch.isMole(position, moment);
      disguises[position]?.wear(figure, isMole ? 1 : 0);
    },

    advance(moment, seconds, isCalm) {
      time += seconds;
      frame = seconds;
      const goal = findDistance(moment);
      // The news that they stop arrives a bit late, and nobody walks back.
      const isBack = goal < distance && distance - goal < 1;
      distance = isBack ? MathUtils.damp(distance, goal, 8, seconds) : goal;
      const gates = listGates(moment);
      tunnel.show(distance);
      planks.show(gates);
      const next = gates[watch.findGates(moment).length];
      const { x } = readSafe(moment.pawns);
      const ahead = { x: watch.findGoal(moment), z: next?.z ?? 0 };
      const isRolling = moment.phase === "PLAYING" && watch.isChoosing(moment);
      track.show({ x, z: safeZ + 0.5 }, isRolling ? ahead : undefined, seconds);
      burst(moment, gates);
      splinters.advance(seconds);
      dust.advance(seconds);
      dirt.advance(seconds);
      const stage = watch.findStage(moment);
      showSafe(moment, stage, isCalm);
      showReveal(moment, stage, seconds);
    },
  };
}

function walkedAt(step: number): number {
  return (countWalkedSteps(step) / stepsPerSecond) * walkingSpeed;
}

/** How deep a safe is in a hole that it has just made, from 0 to 1. */
function holeDepthAt(seconds: number): number {
  const falling = MathUtils.smoothstep(seconds, 0, 0.12);
  return falling * (1 - MathUtils.smoothstep(seconds, 0.35, 0.75));
}

function findShot({ phase }: Moment, distance: number, followed: number): Shot {
  // Whoever is at the edge of the picture leads the way, not the safe. In between,
  // everybody still sees that it moves.
  const x = followed * 0.8;
  if (phase !== "EXPLAINING" && phase !== "RANKING") {
    return {
      // From high above, because everything depends on the planks in front.
      position: [x * 0.9, 0.52 * distance, distance],
      target: [x, 0.8, -0.1],
    };
  }
  // The panel covers the left side, so everybody is on the right.
  const back = distance * 1.36;
  const aside = followed - 0.18 * back;
  return {
    position: [aside * 0.9, 0.36 * back, back],
    target: [aside, 0.8, 0.4],
  };
}

/** What a mole leaves behind, wherever it stands. */
function buildHeap(heap: Thing): void {
  for (const [x, z, radius] of [
    [0, 0.42, 0.36],
    [-0.55, 0.2, 0.36],
    [0.55, 0.22, 0.38],
    [-0.32, 0.55, 0.26],
    [0.34, 0.58, 0.24],
    [-0.78, 0.45, 0.17],
    [0.8, 0.48, 0.15],
  ] as const) {
    const lump = addPart(heap, createBall(radius, 9, 7), cel("#a5764c"));
    lump.position.set(x, 0.08, z);
    lump.scale.y = 0.72;
  }
}

function showHeap(heap: Bone, x: number | null, size: number): void {
  if (x === null) return hidePiece(heap);
  heap.scale.setScalar(Math.max(0.01, size));
  heap.position.set(x, 0, 0);
}

/** A lamp and its light on the ground. */
function buildSpot(spot: Thing): void {
  const glow = createDisc(0.95, 32);
  const light = flat(palette.lampLight, { opacity: 0.55 });
  layDown(addDecal(spot, glow, light, [0, 0.02, 0]));
}

/** The lower half of the picture belongs to the faces to choose from. */
function lookAboveFaces(distance: number, x: number): Shot {
  const back = distance * 1.16;
  return { position: [x, 0.3 * back, back], target: [x, -0.25, 0.4] };
}

/** Close enough to see the face of whoever it was, or of both of them. */
function lookAtMoles(places: readonly number[], reach: number): Shot {
  const [first, last] = [Math.min(...places), Math.max(...places)];
  const x = (first + last) / 2;
  const back = 7 + (last - first) * 1.05;
  return {
    position: [x * (1 - 0.1 / reach), 1.5 + 0.16 * back, back],
    target: [x, 1.25, 0],
  };
}
