import { Group, Vector3 } from "three";
import type { IceRink } from "../../../shared/minigames/black-ice.ts";
import { findGrowth } from "../../../shared/minigames/field-size.ts";
import {
  findLeaders,
  findTilt,
  listShownBlocks,
} from "../../minigames/black-ice/shown-blocks.ts";
import type { Moment } from "../../minigames/moment.ts";
import { actionOf, type Performance } from "../figures/follow-pawn.ts";
import { cel } from "../ink/paint.ts";
import { addPart, type Thing } from "../ink/parts.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { Shower } from "../minigame/shower.ts";
import { createBall, createBlock } from "../shapes/geometries.ts";
import { Aim } from "./aim.ts";
import { buildColdHall } from "./cold-hall.ts";
import { blockHeight, IceBlocks } from "./ice-blocks.ts";
import { Flashes, Trails } from "./impacts.ts";
import { buildPlate } from "./plate.ts";
import { PointSigns } from "./points.ts";
import { ThinIce } from "./thin-ice.ts";

export const fieldOfView = 34;

/** Everybody stands around the ice, so all of it has to be visible. */
export function createGameShot(figureCount: number): Shot {
  // A larger plate for more figures needs a bit more distance.
  const distance = 1.05 * findGrowth(figureCount).radius;
  return {
    // A bit to the right, because the title covers the left corner.
    position: [-0.75, 6.8 * distance, 9 * distance],
    target: [-0.75, 0.1, figureCount === 6 ? 0.2 : 0.38],
  };
}
/** The explanation covers the left side, so the ice is on the right. */
const introShot: Shot = {
  position: [-2.6, 5.2, 13.2],
  target: [-2.05, 0.6, 0],
};

/** Glatteis: a plate of ice in a cold store, with water around it. */
export function buildBlackIceScenery(
  rink: IceRink,
  readOwn: () => number,
): BuildScenery {
  return (workshop) => createScenery(workshop, rink, readOwn);
}

function createScenery(
  { baker, materials, camera, cast }: Workshop,
  rink: IceRink,
  readOwn: () => number,
): Scenery {
  const hall = new Group();
  buildColdHall(hall, rink);
  const plate = new Group();
  buildPlate(plate, rink);
  const ice = materials.createGroup(baker.bake(plate));
  const pieces = new Pieces();
  const effects = new Pieces();
  const chips = new Shower(effects, {
    shapes: [chip(0.1), chip(0.07), chip(0.13)],
    count: 70,
    gravity: 11,
    seconds: 0.9,
    lowestY: 0,
  });
  const splashes = new Shower(effects, {
    shapes: [splash(0.08, "#8fd8ea"), splash(0.12, "#e4fbff")],
    count: 90,
    gravity: 13,
    seconds: 1.2,
    lowestY: -0.4,
  });
  const blocks = new IceBlocks(pieces, cast, { chips, splashes });
  const signs = new PointSigns(pieces);
  const thinIce = new ThinIce(pieces);
  const aim = new Aim(pieces);
  const flashes = new Flashes(effects);
  const trails = new Trails(effects);
  pieces.bake(baker, materials);
  effects.bake(baker, materials);
  const gameShot = createGameShot(rink.figureCount);
  let beat = 0;

  /** While the points are counted, everybody shows what they think of them. */
  function judgePoints(
    position: number,
    { seenStep }: Moment,
  ): Performance | undefined {
    if (!rink.isCounted(seenStep)) return undefined;
    const points = rink.pointsAt(rink.counts.at(-1) ?? seenStep);
    const most = Math.max(...points);
    if (points[position] === 0) return { action: "SULK" };
    return points[position] === most ? { action: "CHEER" } : undefined;
  }

  return {
    objects: [
      materials.createGroup(baker.bake(hall)),
      ice,
      pieces.object,
      effects.object,
    ],
    framing: {
      center: new Vector3(0, 0, 0),
      extent: 9.4 * findGrowth(rink.figureCount).radius,
      lineScale: 1.1,
    },
    turnToCamera: 0.45,

    shotFor({ phase, winners, pawns }) {
      if (phase === "EXPLAINING") return { ...introShot, pace: 3 };
      const [winner] = winners;
      const pawn = winner === undefined ? undefined : pawns[winner];
      if (phase !== "RANKING" || !pawn) return { ...gameShot, pace: 2.6 };
      // The ranking covers the left side, so the winner stands on the right.
      const [x, z] = [pawn.x * 0.7, pawn.z * 0.7];
      return {
        position: [x - 1, 3.8, z + 6.8],
        target: [x - 1.5, 0.5, z],
        pace: 2.6,
      };
    },

    performFor(position, moment) {
      const { phase, pawns, step, seenStep } = moment;
      const pawn = pawns[position];
      if (!pawn || actionOf(pawn) !== "STAND") return undefined;
      if (phase === "EXPLAINING") return undefined;
      const shown = position === readOwn() ? step : seenStep;
      if (rink.hasBlock(position, shown)) return { action: "BRACE" };
      return judgePoints(position, moment);
    },

    advance(moment, seconds, isCalm) {
      const { phase, pawns, step, seenStep } = moment;
      const own = readOwn();
      beat += isCalm ? 0 : seconds;
      blocks.hideAll();
      aim.hide();
      signs.hideAll();
      const tilt = findTilt(rink, step);
      ice.rotation.x = tilt;
      const shown = listShownBlocks(rink, moment, own);
      const impacts = blocks.show(rink, shown, tilt, seconds);
      for (const impact of impacts) flashes.add(impact);
      const hardest = Math.max(0, ...impacts.map(({ strength }) => strength));
      if (hardest > 1.5 && !isCalm) camera.shake(Math.min(0.1, hardest * 0.02));
      flashes.advance(seconds, camera.camera.quaternion);
      trails.advance(tilt > 0 ? [] : shown, seconds);
      for (const { x, z } of thinIce.show(tilt > 0 ? [] : shown, seconds)) {
        const place = { x, y: 0.05, z };
        chips.burst(place, { count: 7, spread: 1.5, rise: 2.6 });
      }
      pawns.forEach((pawn, position) => {
        const at = position === own ? step : seenStep;
        if (!rink.hasBlock(position, at)) return;
        blocks.showWaiting(rink, pawn, position, at);
        const isAiming = phase === "PLAYING" || phase === "COUNTDOWN";
        if (position === own && isAiming) aim.show(rink, pawn, own, at);
      });
      if (tilt === 0) showPoints(moment, shown);
      chips.advance(seconds);
      splashes.advance(seconds);
    },
  };

  function showPoints(
    { seenStep }: Moment,
    shown: ReturnType<typeof listShownBlocks>,
  ): void {
    // Once they count for real, nobody shall miss it.
    const isCounted = rink.isCounted(seenStep);
    const scale = isCounted ? 1.45 + 0.12 * Math.sin(beat * 11) : 1;
    for (const { block, points } of findLeaders(rink, shown, seenStep)) {
      const bob = 0.05 * Math.sin(beat * 4 + block.owner);
      const place = {
        x: block.x,
        y: blockHeight + 0.14 + 0.42 * scale + bob,
        z: block.z,
      };
      signs.show(points, place, scale, camera.camera.quaternion);
    }
  }
}

function chip(size: number) {
  return (piece: Thing) => {
    addPart(piece, createBlock(size, size * 0.8, size * 1.2), cel("#e4fbff"));
  };
}

function splash(radius: number, color: string) {
  return (piece: Thing) => {
    addPart(piece, createBall(radius, 8, 6), cel(color));
  };
}
