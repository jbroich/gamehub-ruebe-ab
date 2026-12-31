import { Group, Vector3 } from "three";
import {
  counterfeit,
  findSeatWidth,
  isSorting,
} from "../../../shared/minigames/counterfeit.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import type { Desk } from "../../minigames/counterfeit/desk.ts";
import type { Coat } from "../figures/coating.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { LargeNotes } from "./notes.ts";
import { Places } from "./places.ts";
import { buildRoom } from "./room.ts";

export const fieldOfView = 36;

/** The own note is the largest thing in the picture, the others sit behind. */
export const gameShot: Shot = {
  position: [0, 4.1, 10.7],
  target: [0, 0.42, 0],
};
/** The explanation covers the left side, so the real note is on the right. */
const introShot: Shot = {
  position: [-0.9, 3.1, 10],
  target: [-1.35, 0.85, 2],
};

const covered: Coat = { color: "#6a8fd0", strength: 0.55, glow: "#123f86" };
/** After that, somebody has understood what has just happened. */
const surpriseSeconds = 0.4;

/** Falschgeld: a table, a lot of money, and some of it is real. */
export function buildCounterfeitScenery(desk: Desk): BuildScenery {
  return (workshop) => createScenery(workshop, desk);
}

function createScenery(workshop: Workshop, desk: Desk): Scenery {
  const { baker, materials, camera, cast } = workshop;
  const room = new Group();
  const tableHalfWidth = (cast.length * findSeatWidth(cast.length)) / 2 + 0.35;
  buildRoom(room, tableHalfWidth);
  const pieces = new Pieces();
  const places = new Places(room, pieces, desk.places);
  const large = new Pieces();
  const notes = new LargeNotes(large);
  pieces.bake(baker, materials);
  large.bake(baker, materials);
  let lastMistake = -1;

  return {
    objects: [
      materials.createGroup(baker.bake(room)),
      pieces.object,
      large.object,
    ],
    // Nobody sees the ground behind the table, and a ring that shimmers through
    // would lie on the own note.
    markerSize: 0,
    framing: { center: new Vector3(0, 1, 1), extent: 9.5, lineScale: 1.05 },

    shotFor({ phase, winners, pawns }) {
      if (phase === "EXPLAINING") return { ...introShot, pace: 3 };
      const [winner] = winners;
      const pawn = winner === undefined ? undefined : pawns[winner];
      if (phase !== "RANKING" || !pawn) return { ...gameShot, pace: 2.6 };
      // The ranking covers the left side, so the winner stands on the right.
      return {
        position: [pawn.x - 0.4, 2.5, pawn.z + 6.2],
        target: [pawn.x - 1.25, 1.3, pawn.z],
        pace: 2.8,
      };
    },

    /** Throws with the whole body, and is quite surprised by the dye. */
    performFor(position, { pawns }) {
      const pawn = pawns[position];
      if (!pawn) return undefined;
      if (pawn.staggerSteps > 0) {
        const passed = counterfeit.penaltySteps - pawn.staggerSteps;
        const seconds = passed / stepsPerSecond;
        return seconds < surpriseSeconds
          ? { action: "STAGGER", seconds, heading: 0 }
          : { action: "SULK", heading: 0 };
      }
      if (!isSorting(pawn)) return { action: "STAND", heading: 0 };
      const passed = counterfeit.sortSteps - pawn.shoveCoolDownSteps;
      const side = pawn.facingX < 0 ? -1 : 1;
      return {
        action: "SHOVE",
        seconds: passed / stepsPerSecond,
        heading: side * 0.75,
      };
    },

    coatFor: (position, { pawns }) =>
      (pawns[position]?.staggerSteps ?? 0) > 0 ? covered : undefined,

    advance({ phase, step, pawns }, seconds, isCalm) {
      places.show(desk, pawns, step, isCalm);
      const own = pawns[desk.own];
      if (phase === "EXPLAINING" || phase === "COUNTDOWN") notes.showSample();
      else if (phase === "RANKING") notes.show(undefined, undefined);
      else {
        const { lying, flying } = desk.viewAt(step, own);
        notes.show(lying, flying);
      }
      const mistake = desk.sortingOf(desk.own);
      if (mistake && !mistake.isRight && mistake.step !== lastMistake) {
        lastMistake = mistake.step;
        if (seconds > 0) camera.shake(0.08);
      }
    },
  };
}
