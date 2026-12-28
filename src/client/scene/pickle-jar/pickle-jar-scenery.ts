import { Group, MathUtils, Vector3 } from "three";
import { findDistance } from "../../../shared/minigames/circle.ts";
import {
  findLevel,
  isLying,
  type Jar,
} from "../../../shared/minigames/pickle-jar.ts";
import type { Moment } from "../../minigames/moment.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { followPawn } from "../figures/follow-pawn.ts";
import { Pieces } from "../minigame/pieces.ts";
import { createRoundShot } from "../minigame/round-shot.ts";
import { paddlingDepth, riseHeight } from "./measures.ts";
import { buildGlass, buildPantry, findPourPlace, pipeY } from "./pantry.ts";
import { Slices } from "./slices.ts";
import { buildVinegar, Pour, Surface } from "./vinegar.ts";

export const fieldOfView = 34;

/** The explanation covers the left side, so everybody else is on the right. */
function createIntroShot(radius: number): Shot {
  const { position, target } = createRoundShot(radius);
  const aside = -0.74 * radius;
  return {
    position: [aside, position[1] * 1.05, position[2] * 1.4],
    target: [aside, 0.7, target[2]],
  };
}

/** How quickly somebody goes under and comes up again, as a rate. */
const divingPace = 11;

/** Gurkenglas: a jar as large as a house, seen from where the vinegar is. */
export function buildPickleJarScenery(jar: Jar): BuildScenery {
  return (workshop) => createScenery(workshop, jar);
}

function createScenery(workshop: Workshop, jar: Jar): Scenery {
  const { baker, materials, camera, cast } = workshop;
  const { radius } = jar;
  const still = new Group();
  buildVinegar(still, radius);
  const sinking = new Group();
  buildPantry(sinking, radius);
  buildGlass(sinking, radius);
  const pieces = new Pieces();
  const slices = new Slices(pieces, jar.radii);
  const surface = new Surface(pieces, radius, cast.length);
  const place = findPourPlace(radius);
  const pour = new Pour(pieces, place.x, place.z);
  pieces.bake(baker, materials);
  const world = materials.createGroup(baker.bake(sinking));
  const gameShot = createRoundShot(radius);
  const introShot = createIntroShot(radius);
  /** How deep everybody lies in the vinegar, and whether they just fell in. */
  const depths = cast.map(() => 0);
  const wasLying = cast.map(() => false);
  let time = 0;
  let isFresh = true;

  function dive(moment: Moment, seconds: number): void {
    moment.pawns.forEach((pawn, position) => {
      const isDown = isLying(pawn);
      const goal = isDown ? paddlingDepth : 0;
      const share = isFresh ? 1 : 1 - Math.exp(-divingPace * seconds);
      depths[position] = MathUtils.lerp(depths[position] ?? 0, goal, share);
      if (isDown && !wasLying[position] && !isFresh) {
        surface.splash(pawn.x, pawn.z, 1);
        camera.shake(0.03);
      }
      wasLying[position] = isDown;
    });
    isFresh = false;
  }

  return {
    objects: [materials.createGroup(baker.bake(still)), world, pieces.object],
    framing: {
      center: new Vector3(0, -0.5, -2),
      extent: radius + 6.5,
      lineScale: 1.05,
    },

    shotFor({ phase, pawns, winners }) {
      if (phase === "EXPLAINING") return { ...introShot, pace: 3 };
      const winner = pawns[winners[0] ?? -1];
      if (phase === "RANKING" && winner) {
        // The ranking covers the left side.
        return {
          position: [winner.x - 0.8, 3.6, winner.z + 7.4],
          target: [winner.x - 1.6, 0.75, winner.z],
          pace: 2.8,
        };
      }
      return { ...gameShot, pace: 2.4 };
    },

    advance(moment, seconds, isCalm) {
      time += seconds;
      const { step, pawns, phase } = moment;
      const height = (1 - findLevel(step)) * riseHeight;
      world.position.y = height;
      world.updateMatrixWorld();
      dive(moment, seconds);
      slices.show(jar, moment, seconds, isCalm);
      surface.advance(pawns, time, seconds, isCalm);
      pour.show(height + pipeY, isCalm ? 0 : time, phase === "RANKING");
    },

    direct(figure, position, moment) {
      const pawn = moment.pawns[position];
      if (!pawn) return false;
      const isOver = moment.phase === "RANKING";
      if (isLying(pawn) && isOver) {
        followPawn(figure, pawn, 0, "SULK");
        // Towards whoever has to see how sour they are.
        figure.heading = 0;
      } else if (isLying(pawn) && pawn.staggerSteps === 0) {
        followPawn(figure, pawn, 0, "PADDLE");
      } else if (isOver) return false;
      else followPawn(figure, pawn);
      figure.position.y -= depths[position] ?? 0;
      return true;
    },

    groundBelow(pawn, { step }) {
      const slice = jar
        .slicesAt(step)
        .find(
          (one) => !one.isUnder && findDistance(one, pawn) < one.radius + 0.2,
        );
      return (slice?.height ?? 0) + 0.02;
    },
  };
}
