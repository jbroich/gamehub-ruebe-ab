import { Group, Vector3 } from "three";
import {
  bottleHunt,
  findLoad,
  findMachines,
  findYard,
} from "../../../shared/minigames/bottle-hunt.ts";
import type { Alley } from "../../minigames/bottle-hunt/bottle-hunt.ts";
import type { Moment } from "../../minigames/moment.ts";
import { actionOf, followPawn } from "../figures/follow-pawn.ts";
import type { Figure } from "../figures/figure.ts";
import { chip, Debris } from "../minigame/debris.ts";
import { addGroup } from "../ink/parts.ts";
import { emphasizeField } from "../minigame/emphasis.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { buildAlley } from "./alley.ts";
import { Bottles } from "./bottles.ts";
import { buildCounter, Machines } from "./machines.ts";

export const fieldOfView = 34;

/** Of a whole throw, from the hands at the back to those in front. */
const throwSeconds = 0.3;

/** The whole yard, with all machines. */
export function createGameShot(figureCount: number): Shot {
  const extra = findYard(figureCount).halfWidth - 6;
  return {
    position: [0, 7.4 + extra, 13.25 + 1.64 * extra],
    target: [0, 0, 0.7 * extra - 0.5],
  };
}

/** Pfandjagd: an alley behind the stalls, long after the last order. */
export function buildBottleHuntScenery(alley: Alley): BuildScenery {
  return (workshop) => createScenery(workshop, alley);
}

function createScenery(workshop: Workshop, alley: Alley): Scenery {
  const { baker, materials, camera, cast } = workshop;
  const { figureCount } = alley.details;
  const { halfWidth } = findYard(figureCount);
  const places = findMachines(figureCount);
  const toneOf = emphasizeField(baker);
  const plan = new Group();
  buildAlley(addGroup(plan), figureCount);
  for (const place of places) buildCounter(plan, place);
  const pieces = new Pieces();
  const digits = new Pieces();
  const machines = new Machines(pieces, digits, places);
  const bottles = new Bottles(pieces, cast);
  const shards = new Debris(pieces, {
    shapes: [
      chip(0.13, 0.09, "#6fbf3a", 0.03),
      chip(0.1, 0.14, "#a8642a", 0.03),
      chip(0.09, 0.08, "#7de8ff", 0.03),
    ],
    count: 24,
    life: 0.8,
    gravity: 12,
  });
  pieces.bake(baker, materials);
  digits.bake(baker, materials);
  const gameShot = createGameShot(figureCount);
  /** What the tower of everybody was made of a moment ago. */
  const loads = cast.map(() => 0);
  /** By position, for whatever stands on their heads. */
  const figures = new Map<number, Figure>();
  let time = 0;

  /** Whoever feeds a machine throws one bottle after the other into it. */
  function findService(position: number, { pawns, step }: Moment) {
    const pawn = pawns[position];
    const index = alley.details.machines.findIndex(
      ({ customer }) => customer === position,
    );
    const place = places[index];
    const state = alley.details.machines[index];
    if (!pawn || !place || !state) return undefined;
    const isMoving = Math.hypot(pawn.velocityX, pawn.velocityZ) > 0.6;
    if (isMoving || pawn.y > 0 || pawn.staggerSteps > 0) return undefined;
    const { feedSteps } = bottleHunt;
    const since = (((step - state.tookAt) % feedSteps) + feedSteps) % feedSteps;
    return {
      heading: Math.atan2(place.x - pawn.x, place.z - pawn.z),
      seconds: (since / feedSteps) * throwSeconds,
    };
  }

  return {
    objects: [
      materials.createGroup(baker.bake(plan, { toneOf })),
      pieces.object,
      digits.object,
    ],
    framing: {
      center: new Vector3(0, 0, -0.5),
      extent: halfWidth + 5,
      lineScale: 1.05,
    },

    shotFor({ phase, pawns, winners }) {
      if (phase === "EXPLAINING") {
        // The explanation covers the left side.
        const [, y, z] = gameShot.position;
        return {
          position: [-4.2, y * 0.85, z * 1.06],
          target: [-3.9, 0.4, gameShot.target[2]],
          pace: 3,
        };
      }
      const winner = pawns[winners[0] ?? -1];
      if (phase === "RANKING" && winner) {
        return {
          position: [winner.x - 0.8, 2.7, winner.z + 7.6],
          target: [winner.x - 1.6, 1.1, winner.z],
          pace: 2.8,
        };
      }
      return { ...gameShot, pace: 2.4 };
    },

    direct(figure, position, moment) {
      figures.set(position, figure);
      const pawn = moment.pawns[position];
      if (!pawn || moment.phase === "RANKING") return false;
      const service = findService(position, moment);
      if (service) {
        followPawn(figure, pawn, 0, "THROW", service.seconds);
        figure.heading = service.heading;
        return true;
      }
      const action = actionOf(pawn);
      const isBusy = action === "STAGGER" || action === "SHOVE";
      if (findLoad(pawn) === 0 || isBusy) return false;
      followPawn(figure, pawn, 0, "BALANCE");
      return true;
    },

    advance({ step, pawns, phase }, seconds, isCalm) {
      time += isCalm ? 0 : seconds;
      const { details } = alley;
      bottles.show(details.bottles, step);
      if (machines.show(details.machines, { pawns, step }, seconds, isCalm)) {
        camera.shake(0.04);
      }
      pawns.forEach((pawn, position) => {
        const figure = figures.get(position);
        if (!figure) return;
        const load = findLoad(pawn);
        const lost = (loads[position] ?? 0) - load;
        loads[position] = load;
        // Whoever feeds a machine loses one after the other, and none breaks.
        if (lost > 0 && pawn.staggerSteps > 0) {
          const count = Math.min(9, 2 + 2 * lost);
          shards.burst([pawn.x, 1.9, pawn.z], count, [0, 3, 0.4], 2.4);
          camera.shake(0.02 + 0.01 * lost);
        }
        const carried = phase === "RANKING" ? { ...pawn, load: 0 } : pawn;
        bottles.carry(position, carried, figure, { time, seconds });
      });
      shards.advance(seconds);
    },
  };
}
