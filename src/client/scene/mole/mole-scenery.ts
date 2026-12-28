import { type Bone, Group, MathUtils, Vector3 } from "three";
import {
  countWalkedSteps,
  findGateStep,
  findNextGate,
  findPlace,
  isHalting,
  mole,
  readSafe,
} from "../../../shared/minigames/mole.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import {
  creakSteps,
  type MoleWatch,
  type Stage,
} from "../../minigames/mole/mole-watch.ts";
import type { Moment } from "../../minigames/moment.ts";
import type { Action } from "../figures/animation.ts";
import type { Figure } from "../figures/figure.ts";
import { cel } from "../ink/paint.ts";
import { addPart, type Thing } from "../ink/parts.ts";
import { chip, cloud, Debris } from "../minigame/debris.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { hidePiece, Pieces } from "../minigame/pieces.ts";
import { createBall } from "../shapes/geometries.ts";
import { plankWidth, walkingSpeed, wheelRadius } from "./measures.ts";
import { type GateState, Planks } from "./planks.ts";
import { Safe } from "./safe.ts";
import { buildDarkness, Tunnel } from "./tunnel.ts";

export const fieldOfView = 34;

/** How far everybody leans who pulls to one side. */
const pullTilt = 0.2;
/** How far somebody turns to the side to point at somebody. */
const accusingAngle = 1.05;
/** So long, a crash shakes everybody who carries. */
const shakenSeconds = 0.4;
/** Around the hole, the outer ones step forward to see everybody. */
const circleDepth = 0.55;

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
  const safe = new Safe(pieces, reach + 0.55);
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
  pieces.bake(baker, materials);

  let time = 0;
  /** How long the current frame lasts. */
  let frame = 0;
  let isBeamInHands = true;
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

  function listGates(moment: Moment): GateState[] {
    const passed = watch.findGates(moment);
    const crack = watch.findCrack(moment);
    const creak = watch.findCreak(moment);
    const next = findNextGate(moment.step) - 1;
    const load = readSafe(moment.pawns).x < 0 ? -1 : 1;
    return Array.from({ length: mole.gateCount }, (_, gate): GateState => {
      const { rotten = 0, isCrash = false } = passed[gate] ?? {};
      const isOwn = crack?.gate === gate;
      return {
        z: walkedAt(findGateStep(gate)) - distance,
        broken: isCrash ? rotten : 0,
        // Whatever held shows everybody afterwards which side it would have been.
        crack: isOwn ? crack.side : isCrash ? 0 : rotten,
        isSecret: isOwn && !watch.isPractice(moment),
        load,
        bend: gate === next ? creak : 0,
      };
    });
  }

  function burst(moment: Moment, gates: readonly GateState[]): void {
    const passed = watch.findGates(moment);
    // Whoever opens the page later has missed it.
    shownGates ??= passed.length;
    for (const [index, { rotten, isCrash }] of passed.entries()) {
      if (index < shownGates || !isCrash) continue;
      const x = (rotten * plankWidth) / 2;
      const z = gates[index]?.z ?? 0;
      splinters.burst([x, 0.15, z], 14, [0, 3.2, 0.6], 1.6);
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
    const isDown = stage === "OVER" && !isGone;
    isBeamInHands = !isGone && !isDown;
    const y = wheelRadius + 0.02;
    safe.show({
      x,
      y: isGone ? y - 6 * fallen * fallen : y - drop - 0.09 * creak,
      roll: isGone ? 0.5 * fallen : shiver - speed * 0.04 - drop * 0.3,
      crashes,
    });
  }

  function findAction(position: number, moment: Moment, stage: Stage): Action {
    if (stage === "OVER") {
      const verdict = watch.findVerdict(moment);
      const isMole = watch.isMole(position, moment);
      return verdict?.hasCrewWon === isMole ? "SULK" : "CHEER";
    }
    if (stage === "ACCUSING") {
      return watch.findAccused(position, moment) < 0 ? "STAND" : "ACCUSE";
    }
    if (findCrashAge(moment) < shakenSeconds) return "STAGGER";
    return stage === "SHOCKED" ? "STAND" : "HEAVE";
  }

  function pose(figure: Figure, position: number, moment: Moment): void {
    const pawn = moment.pawns[position];
    if (!pawn) return;
    const stage = watch.findStage(moment);
    const isAround = !isBeamInHands;
    const outside = Math.abs(findPlace(position, figureCount)) / reach;
    const z = isAround ? circleDepth * (outside * 2 - 1) : 0;
    const { position: place } = figure;
    place.set(pawn.x, 0, MathUtils.damp(place.z, z, 6, frame));
    const accused = watch.findAccused(position, moment);
    const target = moment.pawns[accused];
    const side = target ? Math.sign(target.x - pawn.x) : 0;
    figure.heading = stage === "ACCUSING" ? side * accusingAngle : 0;
    const isWalking = moment.phase === "PLAYING" && isBeamInHands;
    figure.speed = isWalking && !isHalting(moment.step) ? walkingSpeed : 0;
    figure.course = 0;
    figure.object.rotation.order = "ZYX";
    figure.object.rotation.z = MathUtils.damp(
      figure.object.rotation.z,
      -watch.findPull(position, moment) * pullTilt,
      9,
      frame,
    );
    figure.perform(findAction(position, moment, stage));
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
      return { ...findShot(moment, far, followed), pace: 2.6 };
    },

    direct(figure, position, moment) {
      pose(figure, position, moment);
      return true;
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
      burst(moment, gates);
      splinters.advance(seconds);
      dust.advance(seconds);
      showSafe(moment, watch.findStage(moment), isCalm);
      heaps.forEach((heap, position) => {
        const pawn = moment.pawns[position];
        showHeap(heap, pawn && watch.isMole(position, moment) ? pawn.x : null);
      });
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
      target: [x, 0.8, 0.4],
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

function showHeap(heap: Bone, x: number | null): void {
  if (x === null) return hidePiece(heap);
  heap.scale.setScalar(1);
  heap.position.set(x, 0, 0);
}
