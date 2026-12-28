import { Group, Vector3 } from "three";
import {
  findBayOf,
  findHalfDepth,
  findSchedule,
} from "../../../shared/minigames/stocktaking.ts";
import type { Stock as KnownStock } from "../../minigames/stocktaking/stock.ts";
import { actionOf } from "../figures/follow-pawn.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { AnswerFields, buildHall } from "./hall.ts";
import { addRack, Shutter, Stock } from "./shelf.ts";

export const fieldOfView = 36;

/** The whole shelf above the heads, and below it everybody who has to run. */
export function findGameShot(figureCount: number): Shot {
  return figureCount > 4
    ? { position: [0, 6.9, 12.2], target: [0, 1.77, -0.7] }
    : { position: [0, 6.3, 11.9], target: [0, 1.88, -1] };
}
/** Inventur: a shelf, a shutter and somebody who helps themselves. */
export function buildStocktakingScenery(known: KnownStock): BuildScenery {
  return (workshop) => createScenery(workshop, known);
}

function createScenery(workshop: Workshop, known: KnownStock): Scenery {
  const { baker, materials, camera, cast } = workshop;
  const halfDepth = findHalfDepth(cast.length);
  const shot = findGameShot(cast.length);
  const hall = new Group();
  buildHall(hall, halfDepth);
  addRack(hall);
  const pieces = new Pieces();
  const stock = new Stock(pieces);
  const shutter = new Shutter(pieces);
  const fields = new AnswerFields(pieces, halfDepth);
  pieces.bake(baker, materials);
  let wasOpen = false;

  return {
    objects: [materials.createGroup(baker.bake(hall)), pieces.object],
    framing: { center: new Vector3(0, 1.2, -1), extent: 11.5, lineScale: 1.05 },
    turnToCamera: 0.5,

    shotFor({ phase, winners, pawns }) {
      const [winner] = winners;
      const pawn = winner === undefined ? undefined : pawns[winner];
      if (phase !== "RANKING" || !pawn) return { ...shot, pace: 2.6 };
      // The ranking covers the left side, so the winner stands on the right.
      return {
        position: [pawn.x - 0.4, 2.6, pawn.z + 6.4],
        target: [pawn.x - 1.3, 1.25, pawn.z - 0.6],
        pace: 2.8,
      };
    },

    /** Everybody shows what they think of the solution. */
    performFor(position, { pawns, phase, seenStep }) {
      const solution = known.solutionAt(seenStep);
      const pawn = pawns[position];
      if (!solution || phase !== "PLAYING" || !pawn) return undefined;
      if (actionOf(pawn) !== "STAND") return undefined;
      const isRight = (solution.points[position] ?? 0) > 0;
      return { action: isRight ? "CHEER" : "SULK", heading: 0 };
    },

    advance({ phase, step, seenStep }, seconds, isCalm) {
      const isWaiting = phase === "EXPLAINING" || phase === "COUNTDOWN";
      const { openShare, shelf } = isWaiting
        ? { openShare: 0, shelf: undefined }
        : known.viewAt(seenStep);
      const solution = known.solutionAt(seenStep);
      const pulse = isCalm ? 1 : 0.5 + 0.5 * Math.sin(step * 0.42);
      const isShown = openShare > 0.5;
      const place = isShown ? solution?.place : undefined;
      // First what was there, then what is there now, over and over.
      const { endsAt } = findSchedule(known.round);
      const isPast = Math.floor((seenStep - endsAt) / 11) % 2 === 0;
      const ghost =
        solution && isShown && (isPast || solution.change === "MISSING")
          ? { good: solution.before, place: solution.place }
          : undefined;
      stock.show(shelf, place, ghost, pulse);

      const isMoving = openShare > 0 && openShare < 1 && seconds > 0;
      shutter.show(openShare, isMoving && !isCalm ? 0.012 : 0);
      if (wasOpen && openShare === 0 && seconds > 0) camera.shake(0.05);
      wasOpen = openShare > 0;
      fields.show(place === undefined ? undefined : findBayOf(place));
    },
  };
}
