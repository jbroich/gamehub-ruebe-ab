import { Group, Vector3 } from "three";
import {
  countGuards,
  findGoal,
  type FloodlightDetails,
  floodlight,
  guardPlace,
  isGuard,
} from "../../../shared/minigames/floodlight.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { Lamps } from "./lamps.ts";
import { Truffles } from "./truffles.ts";
import { buildYard } from "./yard.ts";

export const fieldOfView = 34;

/** The whole yard, from the guards on the wall down to the street. */
export const gameShot: Shot = {
  position: [0, 11.6, 12.4],
  target: [0, 0.65, -1.2],
};
/** The same, next to the explanation. */
export const introShot: Shot = {
  position: [-4.3, 14, 14.4],
  target: [-4.3, 0.5, -0.9],
};

const turnToCamera = 0.5;
/** After that, whoever is blind only feels sorry for themselves. */
const shockSeconds = 0.5;

/** Flutlicht: a yard, a wall, and one light too few. */
export function buildFloodlightScenery(
  readDetails: () => FloodlightDetails,
): BuildScenery {
  return (workshop) => createScenery(workshop, readDetails);
}

function createScenery(
  { baker, materials, camera, cast }: Workshop,
  readDetails: () => FloodlightDetails,
): Scenery {
  const figureCount = cast.length;
  const yard = new Group();
  buildYard(yard, figureCount);
  const pieces = new Pieces();
  const lamps = new Lamps(pieces, figureCount);
  const truffles = new Truffles(pieces, figureCount, findGoal(figureCount));
  pieces.bake(baker, materials);
  let time = 0;
  /** What shook the picture last. */
  let latestCatch = 0;

  return {
    objects: [materials.createGroup(baker.bake(yard)), pieces.object],
    framing: {
      center: new Vector3(0, 1, -0.8),
      extent: 11,
      lineScale: 1,
    },
    turnToCamera,
    markerSize: 1,

    performFor(position, { phase, pawns, seenStep, winners }) {
      const pawn = pawns[position];
      if (!pawn) return undefined;
      if (phase === "RANKING") {
        const action = winners.includes(position) ? "CHEER" : "SULK";
        return { action, heading: 0 };
      }
      if (isGuard(position, figureCount)) return { action: "STAND" };
      const { blindedAt = -Infinity } = readDetails().thieves[position] ?? {};
      const age = seenStep - blindedAt;
      if (age < 0 || age >= floodlight.dazedSteps) return undefined;
      const seconds = age / stepsPerSecond;
      if (seconds > shockSeconds) return { action: "SULK" };
      return { action: "SHOCK", seconds };
    },

    groundBelow(pawn) {
      return pawn.z < floodlight.backZ ? guardPlace.y : 0;
    },

    shotFor({ phase, winners, pawns }) {
      if (phase === "EXPLAINING") return { ...introShot, pace: 3 };
      if (phase !== "RANKING") return { ...gameShot, pace: 2.6 };
      // The ranking covers the left side, so the winners stand on the right.
      if (winners.length === countGuards(figureCount)) {
        const x = pawns[winners[0] ?? 0]?.x ?? 0;
        return {
          position: [x - 1.4, 4.2, 3.4],
          target: [x - 2, 3, guardPlace.z],
          pace: 2.8,
        };
      }
      return {
        position: [-2.6, 7.4, 11.4],
        target: [-2.6, 0.8, 0.6],
        pace: 2.8,
      };
    },

    advance({ pawns, seenStep }, seconds) {
      time += seconds;
      const details = readDetails();
      lamps.show(pawns);
      truffles.show(details, pawns, seenStep, time, turnToCamera);
      for (const { kind, step } of details.news) {
        if (kind !== "BLINDED" || step <= latestCatch || step > seenStep) {
          continue;
        }
        latestCatch = step;
        camera.shake(0.03);
      }
    },
  };
}
