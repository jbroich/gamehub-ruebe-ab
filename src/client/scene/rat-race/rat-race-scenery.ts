import { Group, MathUtils, Vector3 } from "three";
import {
  ratRace,
  readRat,
  type Yard,
} from "../../../shared/minigames/rat-race.ts";
import { type Pawn, stepsPerSecond } from "../../../shared/movement.ts";
import { colorOf } from "../../characters.ts";
import { figureNames, type FigureName } from "../figures/cast.ts";
import type { Figure } from "../figures/figure.ts";
import { headingOf } from "../figures/follow-pawn.ts";
import { seatHeightOf } from "../figures/seat.ts";
import { palette } from "../ink/palette.ts";
import { chip, cloud, Debris, puff } from "../minigame/debris.ts";
import { type Shot, stepBack } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { minigameScale } from "../minigame/sizes.ts";
import { buildBackyard } from "./backyard.ts";
import { CheeseShow } from "./cheese.ts";
import { Rat, saddle } from "./rat.ts";
import { RubbishShow } from "./rubbish.ts";

export const fieldOfView = 34;

/** The own rat is on the left, because everything comes from the right. */
const lookAhead = 3.8;
/** With six lanes, the camera needs a few steps back. */
const roomForSix = 1.14;

export function createGameShot(x: number, laneCount: number): Shot {
  const shot: Shot = {
    position: [x + lookAhead, 7.5, 12.4],
    target: [x + lookAhead, 0.6, -0.3],
  };
  return laneCount > 5 ? stepBack(shot, roomForSix) : shot;
}

/** So long, a rat snaps. */
const biteSteps = 9;
/** From side to side, everybody turns a bit to the camera. */
const turnToCamera = 0.55;
/** In radians for every meter per second, a rat points its nose upwards. */
const pitchPerSpeed = 0.035;

/** Rattenrennen: a backyard, and everything in it that stinks. */
export function buildRatRaceScenery(yard: Yard): BuildScenery {
  return (workshop) => createScenery(workshop, yard);
}

interface Mount {
  readonly rat: Rat;
  /** How far it has run, for its legs. */
  way: number;
  bounce: number;
  pitch: number;
  /** How far it is turned, which takes a moment after every key. */
  heading: number;
  /** What was the case in the frame before. */
  broken: number;
  eaten: number;
  wasStaggering: boolean;
  wasInAir: boolean;
}

function createScenery(workshop: Workshop, yard: Yard): Scenery {
  const { baker, materials, cast } = workshop;
  const place = new Group();
  buildBackyard(place, yard);
  const cellOf = ({ x }: Vector3) => String(Math.round(x / 14));
  const surroundings = materials.createGroup(baker.bake(place, { cellOf }));
  showAllAtOnce(true);
  let framesUntilHidden = 3;

  const pieces = new Pieces();
  const mounts: Mount[] = cast.map((name, position) => ({
    rat: new Rat(pieces, position, colorOf(figureNames.indexOf(name))),
    way: position * 0.7,
    bounce: 0,
    pitch: 0,
    heading: Math.PI / 2,
    broken: -1,
    eaten: -1,
    wasStaggering: false,
    wasInAir: false,
  }));
  const rubbish = new RubbishShow(pieces, yard);
  const cheese = new CheeseShow(pieces, yard);
  const dust = new Debris(pieces, {
    shapes: [cloud(0.12, "#a9bfae"), cloud(0.09, "#c3d0b8")],
    count: 24,
    life: 0.36,
    gravity: -1.5,
    size: [0.5, 1.5],
    spin: 0.1,
  });
  /** What cheese does to a rat comes out at the other end. */
  const stink = new Debris(pieces, {
    shapes: [cloud(0.15, "#a9c83c"), cloud(0.11, "#c6dc5a")],
    count: 20,
    life: 0.5,
    gravity: -2.4,
    size: [0.6, 1.9],
    spin: 0.1,
  });
  const litter = new Debris(pieces, {
    shapes: [
      chip(0.2, 0.28, palette.bone, 0.02),
      chip(0.14, 0.14, palette.rust),
      puff(0.08, palette.leaf),
      chip(0.1, 0.34, palette.acid, 0.03),
      chip(0.16, 0.2, palette.steel),
      chip(0.12, 0.36, palette.plank),
    ],
    count: 48,
    life: 1,
    gravity: 15,
  });
  const crumbs = new Debris(pieces, {
    shapes: [puff(0.07, palette.orange), puff(0.05, palette.lampLight)],
    count: 16,
    life: 0.5,
    gravity: 11,
  });
  pieces.bake(baker, materials);

  const framing = { center: new Vector3(), extent: 13.5, lineScale: 1.05 };
  let beat = 0;
  /** What the camera follows, and how fast that is. */
  const focus = { x: 0, speed: 0, isPlaced: false };
  /** In which step something was seen broken or eaten for the first time. */
  const goneAt = new Map<number, number>();

  /**
   * Whatever the graphics card has never seen, it has to load first. If that
   * happened bit by bit, the race would stop for a moment at every new house.
   */
  function showAllAtOnce(isAll: boolean): void {
    for (const mesh of surroundings.children) mesh.frustumCulled = !isAll;
  }

  /** Runs along evenly, and swings out if the own rat is stopped. */
  function follow(x: number, speed: number, seconds: number): void {
    if (!focus.isPlaced) {
      Object.assign(focus, { x, speed, isPlaced: true });
      return;
    }
    focus.speed += (speed - focus.speed) * (1 - Math.exp(-9 * seconds));
    focus.x += focus.speed * seconds;
    focus.x += (x - focus.x) * (1 - Math.exp(-9 * seconds));
  }

  /** In seconds, or nothing if it is still there. */
  function findSecondsGone(
    id: number,
    step: number,
    latest: ReadonlySet<number>,
  ): number | undefined {
    const since = yard.goneSince(id) ?? Infinity;
    if (since > step && !latest.has(id)) {
      goneAt.delete(id);
      return undefined;
    }
    const at = goneAt.get(id) ?? Math.min(since, step);
    goneAt.set(id, at);
    return (step - at) / stepsPerSecond;
  }

  function showRat(mount: Mount, pawn: Pawn, seconds: number): void {
    const { rat } = mount;
    const state = readRat(pawn);
    const speed = Math.hypot(pawn.velocityX, pawn.velocityZ);
    const isInAir = pawn.y > 0.04 && pawn.velocityY !== 0;
    mount.way += Math.max(0, pawn.velocityX) * seconds;
    const missing = headingOf(pawn) - mount.heading;
    mount.heading += missing * (1 - Math.exp(-25 * seconds));
    mount.pitch = isInAir ? -pitchPerSpeed * pawn.velocityY : 0;
    const snapping =
      pawn.shoveCoolDownSteps - ratRace.bite.coolDown + biteSteps;
    const { body } = rat;
    mount.bounce = rat.show({
      way: mount.way,
      speed: Math.abs(pawn.velocityX),
      isInAir,
      pitch: mount.pitch,
      frenzy: MathUtils.clamp(state.boost / 6, 0, 1),
      bite: Math.sin(MathUtils.clamp(snapping / biteSteps, 0, 1) * Math.PI),
      daze: MathUtils.clamp(pawn.staggerSteps / 8, 0, 1),
      beat: beat + mount.way * 0.01,
    });
    body.position.set(pawn.x, pawn.y + mount.bounce, pawn.z);
    body.rotation.y = mount.heading;
    if (seconds > 0) throwAround(mount, pawn, seconds, { isInAir, speed });
    mount.broken = state.broken;
    mount.eaten = state.eaten;
    mount.wasStaggering = pawn.staggerSteps > 0;
    mount.wasInAir = isInAir;
  }

  /** Everything that flies off a rat, or out of whatever it ran into. */
  function throwAround(
    mount: Mount,
    pawn: Pawn,
    seconds: number,
    { isInAir, speed }: { isInAir: boolean; speed: number },
  ): void {
    const { x, z } = pawn;
    const { boost, broken, eaten } = readRat(pawn);
    if (broken !== mount.broken && broken >= 0) {
      const isBin = pawn.velocityX < 0;
      const place = [x + 0.9, isBin ? 1.1 : 0.4, z] as const;
      litter.burst(place, isBin ? 14 : 10, [2.2, 4.8, 0.4], 2.6);
    } else if (pawn.staggerSteps > 0 && !mount.wasStaggering) {
      litter.burst([x, 0.9, z], 3, [0, 3.4, 0.6], 1.8);
    }
    if (eaten !== mount.eaten && eaten >= 0) {
      crumbs.burst([x + 0.9, 0.6, z], 10, [3.5, 3, 0.4], 2);
    }
    if (mount.wasInAir && !isInAir) {
      dust.burst([x, 0.12, z], 4, [-0.6, 0.4, 0], 1.8);
    }
    const hasPassed = (perSecond: number) =>
      Math.floor(beat * perSecond) !== Math.floor((beat - seconds) * perSecond);
    if (boost > 0 && hasPassed(14)) {
      stink.burst([x - 0.95, pawn.y + 0.5, z], 1, [0.6, 0.5, 0], 0.5);
    } else if (speed > 4 && !isInAir && hasPassed(3.5)) {
      dust.burst([x - 0.6, 0.12, z], 1, [-0.8, 0.5, 0], 0.4);
    }
  }

  return {
    objects: [surroundings, pieces.object],
    framing,
    markerSize: 1.75,

    shotFor({ phase }) {
      const shot = createGameShot(focus.x, yard.laneCount);
      // It already moves evenly, so nothing else may hold it back.
      return { ...shot, pace: phase === "PLAYING" ? Infinity : 3 };
    },

    advance(moment, seconds) {
      const { pawns, step } = moment;
      beat += seconds;
      if (framesUntilHidden > 0 && --framesUntilHidden === 0) {
        showAllAtOnce(false);
      }
      const own = pawns[workshop.own];
      // Whoever only watches follows the first one.
      const leader = pawns.reduce((best, pawn) =>
        pawn.x > best.x ? pawn : best,
      );
      const x = own?.x ?? leader.x - 2;
      const isAtEnd = x > ratRace.length + 5;
      follow(
        isAtEnd ? ratRace.length + 5 : x,
        isAtEnd ? 0 : (own ?? leader).velocityX,
        seconds,
      );
      mounts.forEach((mount, position) => {
        const pawn = pawns[position];
        if (pawn) showRat(mount, pawn, seconds);
      });
      const latest = new Set(
        pawns.flatMap((pawn) => {
          const { broken, eaten } = readRat(pawn);
          return [broken, eaten];
        }),
      );
      rubbish.show(focus.x, ({ id }) => findSecondsGone(id, step, latest));
      cheese.show(
        focus.x,
        ({ id }) => findSecondsGone(id, step, latest) !== undefined,
        beat,
      );
      framing.center.set(focus.x + lookAhead, 0.5, 0);
      for (const debris of [dust, stink, litter, crumbs]) {
        debris.advance(seconds);
      }
    },

    direct(figure, position, { pawns }) {
      const [mount, pawn] = [mounts[position], pawns[position]];
      const name = cast[position];
      if (!mount || !pawn || !name) return false;
      ride(figure, name, mount, pawn);
      return true;
    },
  };
}

/** Sits in the saddle, wherever the rat has it right now. */
function ride(
  figure: Figure,
  name: FigureName,
  { heading, bounce, pitch }: Mount,
  { x, y, z, staggerSteps, velocityX }: Pawn,
): void {
  // Whoever hits something flies up and lands in the saddle again.
  const isThrown = staggerSteps > 0;
  const { steps } = velocityX < 0 ? ratRace.crash : ratRace.stumble;
  const share = Math.min(1, staggerSteps / steps);
  const height = isThrown ? Math.sin(share * Math.PI) * 0.6 : 0;
  const [sine, cosine] = [Math.sin(pitch), Math.cos(pitch)];
  const back = saddle.back * cosine + saddle.height * sine;
  const seat =
    saddle.height * cosine -
    saddle.back * sine -
    seatHeightOf(name, minigameScale[name]);
  figure.position.set(
    x + Math.sin(heading) * back,
    y + bounce * 1.15 + seat + height,
    z + Math.cos(heading) * back,
  );
  figure.heading = heading - turnToCamera * Math.sin(heading);
  figure.speed = 0;
  figure.perform(staggerSteps > 3 ? "FALL" : "RIDE");
}
