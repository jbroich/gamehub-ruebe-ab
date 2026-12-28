import { Group, Vector3 } from "three";
import {
  findAlleyHalfWidth,
  findLoad,
  findMachines,
} from "../../../shared/minigames/bottle-hunt.ts";
import type { Alley } from "../../minigames/bottle-hunt/bottle-hunt.ts";
import type { Moment } from "../../minigames/moment.ts";
import {
  actionOf,
  followPawn,
  type Performance,
} from "../figures/follow-pawn.ts";
import type { Figure } from "../figures/figure.ts";
import { chip, Debris } from "../minigame/debris.ts";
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

/** The whole alley, with both machines below the title. */
export function createGameShot(halfWidth: number): Shot {
  const extra = halfWidth - 6;
  return {
    position: [0, 7.05 + 0.45 * extra, 13.15 + 1.75 * extra],
    target: [0, 0, -1.3 + 0.85 * extra],
  };
}

/** Pfandjagd: an alley behind the stalls, long after the last order. */
export function buildBottleHuntScenery(alley: Alley): BuildScenery {
  return (workshop) => createScenery(workshop, alley);
}

function createScenery(workshop: Workshop, alley: Alley): Scenery {
  const { baker, materials, camera, cast } = workshop;
  const { figureCount } = alley.details;
  const halfWidth = findAlleyHalfWidth(figureCount);
  const places = findMachines(figureCount);
  const plan = new Group();
  buildAlley(plan, halfWidth);
  for (const place of places) buildCounter(plan, place);
  const pieces = new Pieces();
  const machines = new Machines(pieces, places);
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
  const gameShot = createGameShot(halfWidth);
  /** What the tower of everybody was made of a moment ago. */
  const loads = cast.map(() => 0);
  /** By position, for whatever stands on their heads. */
  const figures = new Map<number, Figure>();
  let time = 0;

  function perform(position: number, moment: Moment): Performance | undefined {
    const pawn = moment.pawns[position];
    if (!pawn || findLoad(pawn) === 0) return undefined;
    const action = actionOf(pawn);
    const isBusy = action === "STAGGER" || action === "SHOVE";
    return isBusy ? undefined : { action: "BALANCE" };
  }

  return {
    objects: [materials.createGroup(baker.bake(plan)), pieces.object],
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
      const hauls = perform(position, moment);
      if (!pawn || !hauls || moment.phase === "RANKING") return false;
      followPawn(figure, pawn, 0, hauls.action);
      return true;
    },

    advance({ step, pawns, phase }, seconds, isCalm) {
      time += isCalm ? 0 : seconds;
      const { details } = alley;
      bottles.show(details.bottles, step);
      if (machines.show(details.machines, step, seconds, isCalm)) {
        camera.shake(0.05);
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
