import { Group, Vector3 } from "three";
import {
  bellStep,
  type Deed,
  type LastOrderDetails,
  listMissing,
  planKitchen,
} from "../../../shared/minigames/last-order.ts";
import { findGrowth } from "../../../shared/minigames/field-size.ts";
import type { Pawn } from "../../../shared/movement.ts";
import { colorOf } from "../../characters.ts";
import { figureDesigns, figureNames } from "../figures/cast.ts";
import { actionOf } from "../figures/follow-pawn.ts";
import { cel } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart, type Thing } from "../ink/parts.ts";
import { chip, Debris } from "../minigame/debris.ts";
import { type Shot, stepBack } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { minigameScale } from "../minigame/sizes.ts";
import { createBall, createCylinder } from "../shapes/geometries.ts";
import { Counters } from "./counters.ts";
import { Hands, raisedBy } from "./hands.ts";
import { buildKitchen, findWall } from "./kitchen.ts";
import { Pantry } from "./pantry.ts";
import { Signs } from "./signs.ts";

export const fieldOfView = 34;

/** From above the front. In front of everybody lies what they have to serve. */
export function createGameShot(figureCount: number): Shot {
  const { width } = findGrowth(figureCount);
  const shot: Shot = { position: [0, 9.2, 12.6], target: [0, 0.35, 0.35] };
  return stepBack(shot, 1 + 0.9 * (width - 1));
}
/** The explanation covers the left side, so everything else is on the right. */
const introShot: Shot = {
  position: [-3.4, 4.6, 10.4],
  target: [-2.6, 1.3, -0.6],
};

/** So long, the bell swings, and somebody is proud of what they have served. */
const swingSteps = 60;
const proudSteps = 16;

/** Letzte Bestellung: everything is there, just never where it is needed. */
export function buildLastOrderScenery(
  read: () => LastOrderDetails,
): BuildScenery {
  return (workshop) => createScenery(workshop, read);
}

function createScenery(
  { baker, materials, camera, cast, own }: Workshop,
  read: () => LastOrderDetails,
): Scenery {
  const plan = planKitchen(cast.length);
  const gameShot = createGameShot(cast.length);
  const room = new Group();
  const colors = cast.map((name) => colorOf(figureNames.indexOf(name)));
  buildKitchen(room, plan, colors);
  const food = new Pieces();
  const pantry = new Pantry(food);
  food.bake(baker, materials);
  const pieces = new Pieces();
  const heights = cast.map((name) => {
    const { crown, size } = figureDesigns[name];
    return (crown.at[1] + crown.length) * size * minigameScale[name];
  });
  const counters = new Counters(pieces, plan, own);
  const hands = new Hands(heights, plan, counters);
  const signs = new Signs(pieces, plan);
  const bell = pieces.add(buildBell);
  bell.position.set(0, 3.75, findWall(plan) + 0.6);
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

  let latestDeed = read().deeds.at(-1)?.id ?? -1;
  let beat = 0;

  function notice({ what, by, victim }: Deed, pawns: readonly Pawn[]): void {
    const counter = plan.counters[victim ?? by];
    const pawn = pawns[by];
    if (!counter || !pawn) return;
    if (what === "FINISH") {
      sparks.burst([counter.x, 1.2, counter.z], 12, [0, 5, 0.6], 2.6);
      camera.shake(0.03);
    } else if (what === "BRING" || what === "STEAL") {
      sparks.burst([counter.x, 1.1, counter.z], 4, [0, 3, 0.4], 1.6);
    } else if (what === "DROP") {
      sparks.burst([pawn.x, 2, pawn.z], 4, [0, 2.5, 0], 1.8);
    }
  }

  function swingBell(step: number): void {
    const age = step - bellStep;
    const left = age < 0 ? 0 : Math.max(0, 1 - age / swingSteps);
    bell.rotation.z = left > 0 ? 0.9 * left * Math.sin(age * 0.7) : 0;
    bell.scale.setScalar(1 + 0.25 * left);
  }

  const isCarrying = (position: number) =>
    (read().carried[position] ?? null) !== null;

  return {
    objects: [
      materials.createGroup(baker.bake(room)),
      food.object,
      pieces.object,
    ],
    framing: {
      center: new Vector3(0, 0.4, -0.4),
      extent: plan.halfWidth + 5,
      lineScale: 1.05,
    },

    turnToCamera: 0.45,

    shotFor({ phase, winners, pawns }) {
      if (phase === "EXPLAINING") return { ...introShot, pace: 3 };
      if (phase !== "RANKING") return { ...gameShot, pace: 2.6 };
      return { ...findVictoryShot(winners, pawns), pace: 2.2 };
    },

    performFor(position, { pawns, step }) {
      const pawn = pawns[position];
      if (!pawn) return undefined;
      const action = actionOf(pawn);
      const isFree = ["STAND", "WALK", "RUN", "JUMP"].includes(action);
      if (!isFree) return undefined;
      if (isCarrying(position)) return { action: "HOIST" };
      // Towards the counter, which is also where the camera is.
      if (read().thefts[position]) return { action: "TUG", heading: 0 };
      const served = read().deeds.findLast(
        ({ by, what }) => by === position && what === "FINISH",
      );
      const isProud = served && step - served.step < proudSteps;
      return isProud && action === "STAND" ? { action: "CHEER" } : undefined;
    },

    raiseTag: (position, { phase }) =>
      phase !== "RANKING" && isCarrying(position) ? raisedBy : 0,

    advance({ pawns, step, phase }, seconds, isCalm) {
      const details = read();
      beat += seconds;
      const isOver = phase === "RANKING";
      pantry.open();
      if (isOver) counters.hide();
      else {
        counters.show(details, pantry, step);
        hands.show(details, pawns, pantry, step);
      }
      hands.showLoose(details, pantry, step);
      pantry.close();
      const isSearching = !isOver && own >= 0 && !isCarrying(own);
      signs.show(isSearching ? listMissing(details, own) : [], beat, isCalm);
      for (const deed of details.deeds) {
        if (deed.id > latestDeed) notice(deed, pawns);
      }
      latestDeed = details.deeds.at(-1)?.id ?? latestDeed;
      swingBell(step);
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
