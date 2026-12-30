import { type Bone, Group, MathUtils, Vector3 } from "three";
import {
  type HazardKind,
  iceRamp,
} from "../../../shared/minigames/ice-ramp.ts";
import {
  readTray,
  trayRide,
  type TrayRun,
  wayOf,
} from "../../../shared/minigames/tray-ride.ts";
import type { Pawn } from "../../../shared/movement.ts";
import { colorOf } from "../../characters.ts";
import { figureNames, type FigureName } from "../figures/cast.ts";
import type { Figure } from "../figures/figure.ts";
import { headingOf } from "../figures/follow-pawn.ts";
import { seatHeightOf } from "../figures/seat.ts";
import { palette } from "../ink/palette.ts";
import type { Moment } from "../../minigames/moment.ts";
import { chip, cloud, Debris, puff } from "../minigame/debris.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { minigameScale } from "../minigame/sizes.ts";
import { stopTumbling, tumble } from "../minigame/tumble.ts";
import { BoxPile } from "./box-pile.ts";
import { buildColdRamp } from "./cold-ramp.ts";
import { buildHazards, HazardShow } from "./hazards.ts";
import { slantAt } from "./on-ramp.ts";
import { addTray, seatHeight } from "./tray.ts";
import { Wind } from "./wind.ts";

export const fieldOfView = 40;

/** Behind and above, because everything comes from in front. */
const camera = { above: 9.8, behind: 12, ahead: 2.6 } as const;
/** At full speed, the camera dives down behind the gang and shows more. */
const dive = { above: 8.5, behind: 11.4, widening: 1.16 } as const;
/** How far the picture leans into a bend, in radians. */
const mostRoll = 0.075;
/** With six, the ramp is wider. */
const roomForSix = 1.16;
/** Whoever is further behind than this has to catch up out of sight. */
const longestField = 13;
/** So far behind the middle of the picture, a tray is above all signs. */
const furthestBehind = 3.4;
/** So far ahead of it, there is still room to fly. */
const furthestAhead = 6.2;
/** Who comes to rest in the boxes is what everybody looks at in the end. */
const lastFocus = iceRamp.length + 6.5;

/** Which part of the way the picture shows. */
export function findFocus(pawns: readonly Pawn[], own: number): number {
  const ways = pawns.map(wayOf);
  const first = Math.max(...ways);
  const last = Math.max(Math.min(...ways), first - longestField);
  // The closer together they are, the more of the way ahead fits in.
  const middle = Math.max((first + last) / 2, last + furthestBehind);
  const mine = ways[own];
  const focus =
    mine === undefined
      ? middle
      : MathUtils.clamp(middle, mine - furthestAhead, mine + furthestBehind);
  return Math.min(lastFocus, focus);
}

/** @param rush How fast it goes, from 0 at the start to 1. */
export function createGameShot(
  { ramp }: TrayRun,
  focus: number,
  rush = 0,
): Shot {
  const scale = ramp.halfWidth > 5 ? roomForSix : 1;
  const above = MathUtils.lerp(camera.above, dive.above, rush);
  const behind = MathUtils.lerp(camera.behind, dive.behind, rush);
  const { ahead } = camera;
  // The camera takes the bends wider than the trays do.
  const middle = (way: number) =>
    (ramp.centerAt(way - 5) + ramp.centerAt(way) + ramp.centerAt(way + 5)) / 3;
  return {
    position: [
      0.8 * middle(focus - 2),
      ramp.floorAt(focus) + above * scale,
      -focus + behind * scale,
    ],
    target: [
      0.8 * middle(focus + ahead) + 0.2 * middle(focus - 2),
      ramp.floorAt(focus + ahead),
      -focus - ahead,
    ],
    widening: MathUtils.lerp(1, dive.widening, rush),
  };
}

/** How fast somebody is, from 0 at the usual speed of the start to 1. */
export function findRush({ velocityZ }: Pawn): number {
  const { top, bottom } = iceRamp.pace;
  return MathUtils.clamp((-velocityZ - top) / (1.25 * (bottom - top)), 0, 1);
}

/** Schlittenfahrt: the ramp of the cold store, and whoever slides down on it. */
export function buildTrayRideScenery(run: TrayRun): BuildScenery {
  return (workshop) => createScenery(workshop, run);
}

interface Mount {
  readonly joint: Bone;
  heading: number;
  roll: number;
  /** What was the case in the frame before. */
  crash: HazardKind | undefined;
  wasInAir: boolean;
  boost: number;
}

const splinters: Readonly<Record<HazardKind, string>> = {
  BLOCK: "ice",
  HAM: "meat",
  FORKLIFT: "wood",
  GAP: "ice",
};

function createScenery(workshop: Workshop, run: TrayRun): Scenery {
  const { baker, materials, cast } = workshop;
  const { ramp } = run;
  const place = new Group();
  buildColdRamp(place, ramp);
  buildHazards(place, ramp);
  const cellOf = ({ z }: Vector3) => String(Math.round(z / 16));
  const surroundings = materials.createGroup(baker.bake(place, { cellOf }));
  // Whatever the graphics card has never seen, it has to load first. If that
  // happened bit by bit, the ride would stop for a moment at every new wall.
  let framesUntilHidden = 3;
  for (const mesh of surroundings.children) mesh.frustumCulled = false;

  const pieces = new Pieces();
  const mounts = cast.map((name): Mount => ({
    joint: addTray(pieces, colorOf(figureNames.indexOf(name))),
    heading: Math.PI,
    roll: 0,
    crash: undefined,
    wasInAir: false,
    boost: 0,
  }));
  const hazards = new HazardShow(pieces, ramp);
  const boxes = new BoxPile(pieces, ramp);
  const wind = new Wind(pieces, ramp);
  const spray = new Debris(pieces, {
    shapes: [cloud(0.12, "#e6f5f0"), cloud(0.09, "#c3e0e0")],
    count: 44,
    life: 0.42,
    gravity: 5,
    size: [0.5, 1.5],
    spin: 0.1,
    lowest: -Infinity,
  });
  const shards = new Debris(pieces, {
    shapes: [
      chip(0.2, 0.22, "#d9fbf4", 0.12),
      chip(0.12, 0.16, "#aee6dd", 0.1),
      puff(0.08, "#ffffff"),
    ],
    count: 26,
    life: 0.9,
    gravity: 15,
    lowest: -Infinity,
  });
  const scraps = new Debris(pieces, {
    shapes: [
      chip(0.12, 0.4, palette.plank),
      chip(0.16, 0.2, palette.orange),
      puff(0.1, "#b8402e"),
      chip(0.1, 0.3, palette.darkPlank),
    ],
    count: 20,
    life: 0.9,
    gravity: 15,
    lowest: -Infinity,
  });
  pieces.bake(baker, materials);

  const framing = {
    center: new Vector3(),
    extent: ramp.halfWidth > 5 ? 19 : 17,
    lineScale: 1,
  };
  const focus = { way: 0, isPlaced: false };
  const feeling = { rush: 0, roll: 0, wasInAir: false };
  const middle = new Vector3();
  let beat = 0;

  function follow(goal: number, seconds: number): void {
    if (!focus.isPlaced) Object.assign(focus, { way: goal, isPlaced: true });
    focus.way += (goal - focus.way) * (1 - Math.exp(-7 * seconds));
  }

  /** What the own ride feels like. Whoever only watches rides with the first. */
  function feel({ pawns }: Moment, seconds: number, isCalm: boolean): void {
    const leader = pawns.toSorted((one, other) => one.z - other.z)[0];
    const pawn = pawns[workshop.own] ?? leader;
    if (!pawn) return;
    const { crash, place } = readTray(pawn);
    const rush = isCalm || place > 0 ? 0 : findRush(pawn);
    // It takes a moment to get up to speed, and a crash ends it at once.
    const pace = crash ? 6 : 2.4;
    feeling.rush += (rush - feeling.rush) * (1 - Math.exp(-pace * seconds));
    const bend = ramp.leanAt(focus.way + 3) + 0.05 * pawn.velocityX;
    const roll = isCalm || crash || place > 0 ? 0 : 0.14 * bend;
    const goal = MathUtils.clamp(roll, -mostRoll, mostRoll);
    feeling.roll += (goal - feeling.roll) * (1 - Math.exp(-4 * seconds));
    const isInAir = pawn.velocityY !== 0;
    if (feeling.wasInAir && !isInAir && !isCalm) workshop.camera.shake(0.08);
    feeling.wasInAir = isInAir;
    wind.show(focus.way, feeling.rush, seconds);
  }

  function showTray(mount: Mount, pawn: Pawn, seconds: number): void {
    const { joint } = mount;
    const { crash } = readTray(pawn);
    const way = wayOf(pawn);
    const isInAir = pawn.velocityY !== 0 && !crash;
    const { ahead, spin } = findSlip(pawn);
    // A tray that was rammed goes around once, a lonely one twice.
    const missing = headingOf(pawn) - mount.heading;
    const turn = Math.atan2(Math.sin(missing), Math.cos(missing));
    mount.heading += turn * (1 - Math.exp(-14 * seconds));
    const lean = MathUtils.clamp(pawn.velocityX * -0.035, -0.2, 0.2);
    mount.roll += (lean - mount.roll) * (1 - Math.exp(-12 * seconds));
    const spot = way + ahead;
    const onPlanks = crash ? 0 : pawn.y - ramp.floorAt(way);
    joint.position.set(pawn.x, ramp.floorAt(spot) + onPlanks + 0.02, -spot);
    joint.rotation.set(
      isInAir ? -0.035 * pawn.velocityY - 0.05 : slantAt(way),
      mount.heading + spin,
      crash ? Math.sin(spin * 1.5) * 0.12 : mount.roll,
    );
    if (seconds > 0) throwAround(mount, pawn, seconds);
    mount.crash = crash;
    mount.wasInAir = isInAir;
  }

  /** Everything that flies off a tray, or off whatever it ran into. */
  function throwAround(mount: Mount, pawn: Pawn, seconds: number): void {
    const { x, y, z, velocityX, velocityZ } = pawn;
    const { crash, boost } = readTray(pawn);
    if (crash && !mount.crash) {
      const debris = splinters[crash] === "ice" ? shards : scraps;
      debris.burst([x, y + 0.7, z - 0.6], 9, [0, 4.6, -1.6], 2.6);
      spray.burst([x, y + 0.3, z], 4, [0, 1.6, -1.4], 1.8);
    }
    const isInAir = pawn.velocityY !== 0;
    if (mount.wasInAir && !isInAir) {
      spray.burst([x, y + 0.1, z], 5, [0, 1.4, 0.4 * velocityZ], 1.9);
    }
    const hasPassed = (perSecond: number) =>
      Math.floor(beat * perSecond) !== Math.floor((beat - seconds) * perSecond);
    if (isInAir || !hasPassed(boost > 0 ? 20 : 11)) return;
    const isCarving = Math.abs(velocityX) > 3.2;
    if (isCarving || crash || boost > 0 || pawn.staggerSteps > 0) {
      const aside = -0.4 * Math.sign(velocityX);
      const speed = [-0.2 * velocityX, 1.3, 0.5 * velocityZ] as const;
      spray.burst([x + aside, y + 0.12, z + 0.5], 1, speed, 0.7);
    }
  }

  return {
    objects: [surroundings, pieces.object],
    framing,
    markerSize: 1.5,

    shotFor({ phase }) {
      const { rush, roll } = feeling;
      const shot = { ...createGameShot(run, focus.way, rush), roll };
      // It already moves evenly, so nothing else may hold it back.
      return { ...shot, pace: phase === "PLAYING" ? Infinity : 3 };
    },

    groundBelow: (pawn) => run.groundAt(pawn),

    advance(moment, seconds, isCalm) {
      const { pawns, step } = moment;
      beat += seconds;
      if (framesUntilHidden > 0 && --framesUntilHidden === 0) {
        for (const mesh of surroundings.children) mesh.frustumCulled = true;
      }
      follow(findFocus(pawns, workshop.own), seconds);
      feel(moment, seconds, isCalm);
      mounts.forEach((mount, position) => {
        const pawn = pawns[position];
        if (pawn) showTray(mount, pawn, seconds);
      });
      hazards.show(step);
      boxes.show(pawns, seconds);
      framing.center.set(
        ramp.centerAt(focus.way + 5),
        ramp.floorAt(focus.way + 5),
        -focus.way - 5,
      );
      for (const debris of [spray, shards, scraps]) debris.advance(seconds);
    },

    direct(figure, position, { pawns }) {
      const [mount, pawn] = [mounts[position], pawns[position]];
      const name = cast[position];
      if (!mount || !pawn || !name) return false;
      const { crash } = readTray(pawn);
      if (crash) flyOff(figure, pawn, middle);
      else ride(figure, name, mount, pawn);
      return true;
    },
  };

  /** Off the tray, onto the belly, after the tray, and back onto it. */
  function flyOff(figure: Figure, pawn: Pawn, body: Vector3): void {
    const { steps } = trayRide.crash;
    const share = 1 - pawn.staggerSteps / steps;
    const way = wayOf(pawn);
    const flight = Math.min(1, share / 0.42);
    const slide = MathUtils.smoothstep(share, 0.84, 1);
    const ahead = 0.5 * Math.sin(Math.PI * share);
    const height = 0.38 + 0.5 * (1 - flight) + 1.7 * 4 * flight * (1 - flight);
    body.set(
      pawn.x,
      ramp.floorAt(way + ahead) + height + 0.55 * slide,
      pawn.z - ahead,
    );
    figure.speed = 0;
    figure.perform("FALL");
    // Twice around in the air, and then flat on the ice.
    const angle = 2.5 * Math.PI * flight - 0.5 * Math.PI * slide;
    tumble(figure, body, Math.PI + 0.3 * Math.sin(position(pawn)), angle);
  }
}

/** Nobody lies there like everybody else. */
function position({ x }: Pawn): number {
  return x * 1.7;
}

/** Where the tray is that has lost its rider, or that was rammed. */
function findSlip(pawn: Pawn): { ahead: number; spin: number } {
  const { crash, trick } = readTray(pawn);
  if (trick > 0) {
    const share = 1 - trick / trayRide.trick.steps;
    const side = pawn.velocityX < 0 ? 1 : -1;
    return { ahead: 0, spin: side * 2 * Math.PI * share };
  }
  if (crash) {
    const share = 1 - pawn.staggerSteps / trayRide.crash.steps;
    const ahead = 2.3 * Math.sin(Math.PI * Math.min(1, share * 1.02));
    return { ahead, spin: share * 4 * Math.PI };
  }
  if (pawn.shovedBy === undefined) return { ahead: 0, spin: 0 };
  const share = 1 - pawn.staggerSteps / trayRide.ram.spinSteps;
  const side = pawn.velocityX < 0 ? 1 : -1;
  return { ahead: 0, spin: side * 2 * Math.PI * share };
}

/** Sits on the tray, wherever that is right now. */
function ride(
  figure: Figure,
  name: FigureName,
  { heading, joint }: Mount,
  pawn: Pawn,
): void {
  stopTumbling(figure);
  const { spin } = findSlip(pawn);
  const { x, y, z } = joint.position;
  const seat = seatHeight - seatHeightOf(name, minigameScale[name]);
  figure.position.set(x, y + seat, z);
  figure.place(figure.position, heading + spin);
  figure.object.rotation.order = "YXZ";
  figure.object.rotation.z = joint.rotation.z;
  figure.speed = 0;
  const isHit = pawn.staggerSteps > 0;
  figure.perform(isHit ? "FALL" : "RIDE");
}
