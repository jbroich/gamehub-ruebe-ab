import { Group, Vector3 } from "three";
import {
  countPotatoes,
  findPotatoOf,
  findYard,
  hotPotato,
  type PotatoYard,
} from "../../../shared/minigames/hot-potato.ts";
import type { Moment } from "../../minigames/moment.ts";
import type { Coat } from "../figures/coating.ts";
import { actionOf, headingOf } from "../figures/follow-pawn.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { stopTumbling, tumble } from "../minigame/tumble.ts";
import { buildField } from "./field.ts";
import { Potatoes } from "./potatoes.ts";

export const fieldOfView = 34;

/** Whoever had it when it burst, and whoever stood too close. */
const covered: Coat = {
  color: "#f0d890",
  strength: 0.8,
  glow: "#cfa23a",
};
const splashed: Coat = { color: "#fff0c8", glow: "#5a4614" };
/** For so many steps, they look like it. */
const coveredSteps = 125;
const splashedSteps = 60;
/** In turns, from the ground to the ground. */
const somersaults = 2;
/** Of a flight that ends where it began, see the gravity of `movement.ts`. */
const flightSteps = 2 * hotPotato.burstSpeed;

/** The whole yard, between the title and the cards. */
export function createGameShot(figureCount: number): Shot {
  const extra = findYard(figureCount).halfWidth - 5.9;
  return {
    position: [0, 7 + 0.5 * extra, 13.1 + 1.72 * extra],
    target: [0, 0, -1.4 - 0.1 * extra],
  };
}

/** Heiße Knolle: a fire in a potato field, long after the harvest. */
export function buildHotPotatoScenery(yard: PotatoYard): BuildScenery {
  return (workshop) => createScenery(workshop, yard);
}

function createScenery(workshop: Workshop, yard: PotatoYard): Scenery {
  const { baker, materials, camera, cast } = workshop;
  const field = new Group();
  buildField(field, yard.plan);
  const pieces = new Pieces();
  const potatoes = new Potatoes(
    pieces,
    countPotatoes(cast.length),
    cast.length,
  );
  pieces.bake(baker, materials);
  const gameShot = createGameShot(cast.length);
  const middle = new Vector3();

  /** For how many steps somebody has been covered in mash. */
  function findBurstAge(position: number, { seenStep }: Moment): number {
    const bursts = yard.details.potatoes.flatMap(({ burst }) =>
      burst?.position === position && burst.step <= seenStep
        ? [seenStep - burst.step]
        : [],
    );
    return Math.min(Infinity, ...bursts);
  }

  function isSplashed(position: number, { seenStep }: Moment): boolean {
    return yard.details.potatoes.some(
      ({ burst }) =>
        burst?.splashed.includes(position) &&
        seenStep >= burst.step &&
        seenStep < burst.step + splashedSteps,
    );
  }

  return {
    objects: [materials.createGroup(baker.bake(field)), pieces.object],
    framing: {
      center: new Vector3(0, 0, -0.8),
      extent: yard.plan.halfWidth + 5,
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

    performFor(position, moment) {
      const pawn = moment.pawns[position];
      if (!pawn) return undefined;
      const potato = findPotatoOf(yard.details, position, moment.seenStep);
      const isBusy = pawn.shovedBy !== undefined || pawn.stopSteps;
      if (potato && !isBusy && actionOf(pawn) !== "SHOVE") {
        return { action: "HOIST" };
      }
      // Flat on the back for a moment, and then back on their feet.
      if (findBurstAge(position, moment) < hotPotato.dazedSteps) {
        return { action: "SHOCK" };
      }
      return undefined;
    },

    direct(figure, position, moment) {
      const pawn = moment.pawns[position];
      if (!pawn || moment.phase === "RANKING") return false;
      const age = findBurstAge(position, moment);
      const isFlying = pawn.y > 0 && age < hotPotato.dazedSteps;
      if (!isFlying) {
        stopTumbling(figure);
        return false;
      }
      figure.speed = 0;
      figure.perform("FALL");
      const share = Math.min(1, age / flightSteps);
      middle.set(pawn.x, pawn.y + 0.85, pawn.z);
      const angle = -somersaults * 2 * Math.PI * share;
      tumble(figure, middle, headingOf(pawn), angle);
      return true;
    },

    coatFor(position, moment) {
      if (findBurstAge(position, moment) < coveredSteps) return covered;
      return isSplashed(position, moment) ? splashed : undefined;
    },

    raiseTag: (position, { seenStep }) =>
      findPotatoOf(yard.details, position, seenStep) ? 1 : 0,

    dress(figure, position) {
      potatoes.noticeHands(figure, position);
    },

    advance({ seenStep, pawns }, seconds, isCalm) {
      const { details } = yard;
      if (potatoes.show(details, pawns, seenStep, seconds, isCalm)) {
        camera.shake(0.2);
      }
    },
  };
}
