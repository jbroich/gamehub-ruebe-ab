import { Group, MathUtils, Vector3 } from "three";
import {
  ratRace,
  readRat,
  type Yard,
} from "../../../shared/minigames/rat-race.ts";
import type { Pawn } from "../../../shared/movement.ts";
import { colorOf } from "../../characters.ts";
import { figureNames, type FigureName } from "../figures/cast.ts";
import { jumpSeconds } from "../figures/animation.ts";
import type { Figure } from "../figures/figure.ts";
import { headingOf } from "../figures/follow-pawn.ts";
import { seatHeightOf } from "../figures/seat.ts";
import { palette } from "../ink/palette.ts";
import { chip, cloud, Debris, puff } from "../minigame/debris.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { minigameScale } from "../minigame/sizes.ts";
import { buildBackyard } from "./backyard.ts";
import { Rat, saddle } from "./rat.ts";
import { buildRubbish } from "./rubbish.ts";
import { Smells } from "./smells.ts";

export const fieldOfView = 34;

/** The own rat is on the left, because everything comes from the right. */
const lookAhead = 3.5;
export function createGameShot(x: number): Shot {
  return {
    position: [x + lookAhead, 7.5, 12.4],
    target: [x + lookAhead, 0.6, -0.3],
  };
}
/** In front of the start, a bit from below. The explanation covers the left. */
const introShot: Shot = {
  position: [6.9, 2.05, 8.3],
  target: [-4.3, 1.3, -1.1],
};
/** Whoever gets off stands beside the rat, where the camera is. */
const gettingOff = { aside: 0.85, seconds: 0.4, height: 0.3 } as const;
/** So long, a rat snaps. */
const biteSteps = 9;
/** From side to side, everybody turns a bit to the camera. */
const turnToCamera = 0.55;

/** Rattenrennen: a backyard, and everything in it that stinks. */
export function buildRatRaceScenery(yard: Yard): BuildScenery {
  return (workshop) => createScenery(workshop, yard);
}

interface Mount {
  readonly rat: Rat;
  /** How far it has run, for its legs. */
  way: number;
  bounce: number;
  /** How far it is turned, which takes a moment after every key. */
  heading: number;
  wasDazed: boolean;
  wasMad: boolean;
  wasInAir: boolean;
  /** Since when its rider got off, in seconds. */
  secondsOff: number;
}

function createScenery(workshop: Workshop, yard: Yard): Scenery {
  const { baker, materials, camera, cast } = workshop;
  const place = new Group();
  buildBackyard(place);
  buildRubbish(place, yard);
  const cellOf = ({ x }: Vector3) => String(Math.round(x / 14));
  const surroundings = materials.createGroup(baker.bake(place, { cellOf }));

  const pieces = new Pieces();
  const mounts: Mount[] = cast.map((name, position) => ({
    rat: new Rat(pieces, position, colorOf(figureNames.indexOf(name))),
    way: position * 0.7,
    bounce: 0,
    heading: Math.PI / 2,
    wasDazed: false,
    wasMad: false,
    wasInAir: false,
    secondsOff: 0,
  }));
  const smells = new Smells(pieces, yard);
  const dust = new Debris(pieces, {
    shapes: [cloud(0.12, "#a9bfae"), cloud(0.09, "#c3d0b8")],
    count: 30,
    life: 0.36,
    gravity: -1.5,
    size: [0.5, 1.5],
    spin: 0.1,
  });
  const litter = new Debris(pieces, {
    shapes: [
      chip(0.2, 0.28, palette.bone, 0.02),
      chip(0.14, 0.14, palette.rust),
      puff(0.08, palette.leaf),
      chip(0.1, 0.34, palette.acid, 0.03),
      chip(0.16, 0.2, palette.steel),
    ],
    count: 40,
    life: 1,
    gravity: 15,
  });
  pieces.bake(baker, materials);

  const framing = { center: new Vector3(), extent: 13.5, lineScale: 1.05 };
  let beat = 0;
  /** Where the camera looks, which nobody leaves while they are thrown back. */
  let focus = 0;

  function showRat(mount: Mount, pawn: Pawn, seconds: number): void {
    const { rat } = mount;
    const state = readRat(pawn);
    const speed = Math.hypot(pawn.velocityX, pawn.velocityZ);
    const isInAir = pawn.y > 0.04 && pawn.velocityY !== 0;
    const isDazed = pawn.staggerSteps > 1;
    const isMad = state.madness > 2;
    mount.way += speed * seconds;
    const heading = headingOf(pawn);
    const missing = Math.atan2(
      Math.sin(heading - mount.heading),
      Math.cos(heading - mount.heading),
    );
    mount.heading += missing * (1 - Math.exp(-20 * seconds));
    const snapping =
      pawn.shoveCoolDownSteps - ratRace.bite.coolDown + biteSteps;
    const { body } = rat;
    body.position.set(pawn.x, pawn.y, pawn.z);
    body.rotation.y = mount.heading;
    mount.bounce = rat.show({
      way: mount.way,
      speed,
      isInAir,
      appetite: MathUtils.clamp(state.appetite / 6, 0, 1),
      madness: MathUtils.clamp(state.madness / 6, 0, 1),
      bite: Math.sin(MathUtils.clamp(snapping / biteSteps, 0, 1) * Math.PI),
      daze: MathUtils.clamp(pawn.staggerSteps / 8, 0, 1),
      beat: beat + mount.way * 0.01,
    });
    if (seconds > 0) {
      const back = pawn.x - 0.6;
      if (isDazed && !mount.wasDazed) {
        litter.burst([pawn.x + 0.9, 0.5, pawn.z], 9, [0.5, 4.6, 0.8], 2.4);
        camera.shake(0.05);
      }
      const lands = mount.wasInAir && !isInAir;
      if (lands) dust.burst([pawn.x, 0.12, pawn.z], 3, [-0.6, 0.4, 0], 1.6);
      if (isMad && !mount.wasMad) {
        litter.burst([pawn.x, 0.9, pawn.z], 4, [0, 4, 0.6], 1.8);
      }
      const isRunning = speed > 4 && !isInAir;
      const pace = isMad ? 13 : 3.5;
      if (
        isRunning &&
        Math.floor(beat * pace) !== Math.floor((beat - seconds) * pace)
      ) {
        dust.burst([back, 0.12, pawn.z], 1, [-0.8, 0.5, 0], 0.4);
      }
    }
    mount.wasDazed = isDazed;
    mount.wasMad = isMad;
    mount.wasInAir = isInAir;
  }

  return {
    objects: [surroundings, pieces.object],
    framing,
    markerSize: 1.75,

    shotFor({ phase, pawns, winners }, own) {
      if (phase === "EXPLAINING") return { ...introShot, pace: 3 };
      const winner = pawns[winners[0] ?? -1];
      if (phase === "RANKING" && winner) {
        const { x, z } = winner;
        // The ranking covers the left side, so the winner stands on the right.
        return {
          position: [x + 2.6, 2.2, z + 7.1],
          target: [x - 1.4, 0.85, z + 0.4],
          pace: 2.8,
        };
      }
      // Whoever only watches follows the first one.
      const first = Math.max(...pawns.map(({ x }) => x));
      focus = pawns[own]?.x ?? first - 2;
      focus = Math.min(focus, ratRace.length + 5);
      return { ...createGameShot(focus), pace: phase === "PLAYING" ? 9 : 3 };
    },

    advance({ pawns, phase }, seconds) {
      beat += seconds;
      mounts.forEach((mount, position) => {
        const pawn = pawns[position];
        if (!pawn) return;
        showRat(mount, pawn, seconds);
        const isOff = phase === "RANKING" && pawn.velocityX <= 1.5;
        mount.secondsOff = isOff ? mount.secondsOff + seconds : 0;
      });
      const { x } = camera.target;
      framing.center.set(x, 0.5, 0);
      smells.show(x, beat);
      dust.advance(seconds);
      litter.advance(seconds);
    },

    direct(figure, position, { pawns, phase, winners }) {
      const [mount, pawn] = [mounts[position], pawns[position]];
      const name = cast[position];
      if (!mount || !pawn || !name) return false;
      ride(figure, name, mount, pawn);
      if (phase !== "RANKING" || mount.secondsOff === 0) return true;
      // A rat is too narrow to stand on, so everybody hops off.
      const share = Math.min(1, mount.secondsOff / gettingOff.seconds);
      const bow = Math.sin(share * Math.PI) * gettingOff.height;
      const beside = new Vector3(pawn.x, 0, pawn.z + gettingOff.aside);
      figure.position.lerp(beside, share).setY(figure.position.y + bow);
      figure.heading = 0.25;
      const hasWon = winners.includes(position);
      if (share < 1) figure.perform("JUMP", share * jumpSeconds);
      else figure.perform(hasWon ? "CHEER" : "SULK");
      return true;
    },
  };
}

function ride(
  figure: Figure,
  name: FigureName,
  { heading, bounce }: Mount,
  pawn: Pawn,
): void {
  const { staggerSteps } = pawn;
  const share = staggerSteps / ratRace.crashSteps;
  // Whoever hits something flies up and lands in the saddle again.
  const thrown = staggerSteps > 0 ? Math.sin(share * Math.PI) * 0.55 : 0;
  const seat = saddle.height - seatHeightOf(name, minigameScale[name]);
  figure.position.set(
    pawn.x + Math.sin(heading) * saddle.back,
    pawn.y + bounce * 1.15 + seat + thrown,
    pawn.z + Math.cos(heading) * saddle.back,
  );
  figure.heading = heading - turnToCamera * Math.sin(heading);
  figure.speed = 0;
  figure.perform(staggerSteps > 3 ? "FALL" : "RIDE");
}
