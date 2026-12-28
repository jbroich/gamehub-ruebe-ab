import { Group, Vector3 } from "three";
import {
  countGuards,
  type FloodlightDetails,
  guardY,
  isDazed,
  isGuard,
  readThief,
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
export function createGameShot(figureCount: number): Shot {
  return countGuards(figureCount) > 1
    ? { position: [0, 13.6, 14.9], target: [0, 0.5, -1.3] }
    : { position: [0, 11.6, 12.2], target: [0, 0.65, -0.95] };
}
/** The same, next to the explanation. */
export function createIntroShot(figureCount: number): Shot {
  return countGuards(figureCount) > 1
    ? { position: [-5.2, 17.4, 18.6], target: [-5.2, 0.5, -1.3] }
    : { position: [-4.2, 14, 14.8], target: [-4.2, 0.5, -0.9] };
}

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
  const truffles = new Truffles(pieces, figureCount);
  pieces.bake(baker, materials);
  let time = 0;
  const gameShot = createGameShot(figureCount);
  const introShot = createIntroShot(figureCount);
  let caught = 0;

  return {
    objects: [materials.createGroup(baker.bake(yard)), pieces.object],
    framing: {
      center: new Vector3(0, 1, -0.8),
      extent: 11,
      lineScale: 1,
    },
    turnToCamera,
    markerSize: 1,

    performFor(position, { phase, pawns, winners }) {
      const pawn = pawns[position];
      if (!pawn) return undefined;
      if (phase === "RANKING") {
        const action = winners.includes(position) ? "CHEER" : "SULK";
        return { action, heading: 0 };
      }
      if (isGuard(position, figureCount)) return { action: "STAND" };
      const thief = readThief(pawn);
      if (!isDazed(thief)) return undefined;
      const seconds = thief.caughtSteps / stepsPerSecond;
      if (seconds > shockSeconds) return { action: "SULK" };
      return { action: "SHOCK", seconds };
    },

    groundBelow(pawn, { pawns }) {
      return isGuard(pawns.indexOf(pawn), figureCount) ? guardY : 0;
    },

    shotFor({ phase, winners, pawns }) {
      if (phase === "EXPLAINING") return { ...introShot, pace: 3 };
      if (phase !== "RANKING") return { ...gameShot, pace: 2.6 };
      // The ranking covers the left side, so the winners stand on the right.
      if (winners.length === countGuards(figureCount)) {
        const { x = 0, z = 0 } = pawns[winners[0] ?? 0] ?? {};
        return {
          position: [x - 1.4, 3.8, z + 8.6],
          target: [x - 2, 2.6, z],
          pace: 2.8,
        };
      }
      return {
        position: [-2.6, 7.4, 11.4],
        target: [-2.6, 0.8, 0.6],
        pace: 2.8,
      };
    },

    advance({ pawns }, seconds) {
      time += seconds;
      const details = readDetails();
      lamps.show(pawns);
      truffles.show(pawns, details.stolen, time, turnToCamera);
      if (details.caught > caught) camera.shake(0.03);
      caught = details.caught;
    },
  };
}
