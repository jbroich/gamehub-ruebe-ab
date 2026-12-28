import { type Bone, Group, Vector3 } from "three";
import {
  bellStep,
  hatches,
  type LastOrderDetails,
} from "../../../shared/minigames/last-order.ts";
import type { Pawn } from "../../../shared/movement.ts";
import { figureDesigns } from "../figures/cast.ts";
import { cel } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart, type Thing } from "../ink/parts.ts";
import { chip, Debris } from "../minigame/debris.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { minigameScale } from "../minigame/sizes.ts";
import { createBall, createCylinder } from "../shapes/geometries.ts";
import { buildKitchen, findBellPlace } from "./kitchen.ts";
import { Orders } from "./orders.ts";
import { Pantry } from "./pantry.ts";

export const fieldOfView = 34;

/** From above the front. Above everybody, there has to be room for the slips. */
export const gameShot: Shot = {
  position: [0, 7.7, 11.9],
  target: [0, 1.15, -0.25],
};
/** The explanation covers the left side, so everything else is on the right. */
const introShot: Shot = {
  position: [-3.3, 3.4, 8.4],
  target: [-2.5, 1.75, -1],
};

/** So long, a bell swings, and somebody is proud of what they have served. */
const swingSteps = 40;
const proudSteps = 18;

/** Letzte Bestellung: a kitchen, and much too little of everything in it. */
export function buildLastOrderScenery(
  read: () => LastOrderDetails,
): BuildScenery {
  return (workshop) => createScenery(workshop, read);
}

function createScenery(
  { baker, materials, camera, cast, own }: Workshop,
  read: () => LastOrderDetails,
): Scenery {
  const kitchen = new Group();
  buildKitchen(kitchen);
  const food = new Pieces();
  const pantry = new Pantry(food);
  food.bake(baker, materials);
  const pieces = new Pieces();
  const heights = cast.map((name) => {
    const { crown, size } = figureDesigns[name];
    return (crown.at[1] + crown.length) * size * minigameScale[name];
  });
  const orders = new Orders(pieces, heights, own);
  const bells = hatches.map((hatch) => {
    const bell = pieces.add(buildBell);
    bell.position.copy(findBellPlace(hatch));
    return bell;
  });
  const sparks = new Debris(pieces, {
    shapes: [
      chip(0.16, 0.16, palette.acid, 0.04),
      chip(0.12, 0.12, palette.bone, 0.04),
      chip(0.14, 0.07, palette.red, 0.04),
    ],
    count: 30,
    life: 0.8,
    gravity: 12,
  });
  pieces.bake(baker, materials);

  let knownServices = read().services.length;
  let wasLast = read().isLast;

  function noticeServices(details: LastOrderDetails): void {
    const { services, isLast } = details;
    for (const { hatch } of services.slice(knownServices)) {
      const place = hatches[hatch];
      if (!place) continue;
      const inside = -Math.sign(place.x);
      const from = [place.x + inside * 0.3, 1.5, place.z] as const;
      sparks.burst(from, 9, [inside * 1.4, 4, 0.5], 2);
      camera.shake(0.03);
    }
    knownServices = services.length;
    if (isLast && !wasLast) camera.shake(0.12);
    wasLast = isLast;
  }

  function swingBells(details: LastOrderDetails, step: number): void {
    bells.forEach((bell: Bone, hatch) => {
      const served = details.services.findLast((one) => one.hatch === hatch);
      const since = step - (served?.step ?? -Infinity);
      const sinceLast = details.isLast ? step - bellStep : Infinity;
      const age = Math.min(since, sinceLast < 0 ? Infinity : sinceLast);
      const strength = sinceLast < swingSteps ? 0.9 : 0.5;
      const left = Math.max(0, 1 - age / swingSteps);
      bell.rotation.z = left > 0 ? strength * left * Math.sin(age * 0.75) : 0;
      bell.scale.setScalar(1);
    });
  }

  return {
    objects: [
      materials.createGroup(baker.bake(kitchen)),
      food.object,
      pieces.object,
    ],
    framing: { center: new Vector3(0, 0.4, -0.6), extent: 11, lineScale: 1.05 },

    turnToCamera: 0.45,

    shotFor({ phase, winners, pawns }) {
      if (phase === "EXPLAINING") return { ...introShot, pace: 3 };
      if (phase !== "RANKING") return { ...gameShot, pace: 2.6 };
      return { ...findVictoryShot(winners, pawns), pace: 2.2 };
    },

    performFor(position, { pawns, step }) {
      const pawn = pawns[position];
      const served = read().services.findLast(({ by }) => by === position);
      const isProud = served && step - served.step < proudSteps;
      if (!pawn || !isProud || pawn.staggerSteps > 0) return undefined;
      const speed = Math.hypot(pawn.velocityX, pawn.velocityZ);
      return speed < 1 && pawn.y === 0 ? { action: "CHEER" } : undefined;
    },

    advance({ pawns, step, phase }, seconds) {
      const details = read();
      const { target } = camera;
      const { position } = camera.camera;
      const ground = Math.hypot(position.x - target.x, position.z - target.z);
      const tilt = Math.atan2(position.y - target.y, ground);
      pantry.open();
      if (phase !== "RANKING") {
        orders.show(details, pawns, pantry, { step, tilt, seconds });
        orders.showFlights(details, pawns, pantry, step);
      } else orders.hide();
      orders.showStock(details, pantry);
      orders.showLoose(details, pantry, step);
      pantry.close();
      noticeServices(details);
      swingBells(details, step);
      sparks.advance(seconds);
    },
  };
}

function buildBell(bell: Thing): void {
  const brass = cel("#e0a52a");
  addPart(
    bell,
    createCylinder(0.05, 0.05, 0.3, 10),
    cel(palette.iron),
    [0, 0.12, 0],
  );
  addPart(bell, createBall(0.24, 20, 12), brass, [0, -0.1, 0]);
  addPart(bell, createCylinder(0.24, 0.38, 0.34, 26), brass, [0, -0.27, 0]);
  addPart(bell, createCylinder(0.43, 0.43, 0.08, 26), brass, [0, -0.45, 0]);
  addPart(bell, createBall(0.1, 12, 8), cel(palette.ink), [0, -0.52, 0]);
}

/** The ranking covers the left side, so the winners stand on the right. */
function findVictoryShot(
  winners: readonly number[],
  pawns: readonly Pawn[],
): Shot {
  const standing = pawns.filter((_, position) => winners.includes(position));
  const count = Math.max(1, standing.length);
  const x = standing.reduce((sum, pawn) => sum + pawn.x, 0) / count;
  const z = standing.reduce((sum, pawn) => sum + pawn.z, 0) / count;
  const farthest = Math.max(1, ...standing.map((pawn) => Math.abs(pawn.x - x)));
  const distance = 5.4 + farthest * 1.8;
  return {
    position: [x - distance * 0.06, 1.6 + distance * 0.28, z + distance],
    target: [x - distance * 0.17, 1, z],
  };
}
