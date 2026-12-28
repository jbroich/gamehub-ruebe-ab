import { Group, Vector3 } from "three";
import { type Pan, isGlowing } from "../../../shared/minigames/frying-pan.ts";
import { type Pawn, stepsPerSecond } from "../../../shared/movement.ts";
import { findHeat } from "../../minigames/frying-pan/flat-picture.ts";
import { followPawn } from "../figures/follow-pawn.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { createRoundShot } from "../minigame/round-shot.ts";
import { buildPan, Flames, Heat } from "./iron.ts";
import { buildKitchen } from "./kitchen.ts";

export const fieldOfView = 34;

/** How far the pan tilts, as an angle, for a slide of one meter per second. */
const steepness = 0.05;
/** So long, somebody screams. */
const screamSteps = 0.55 * stepsPerSecond;

/** Bratfett: a pan as large as a room, on a stove as large as a street. */
export function buildFryingPanScenery(pan: Pan): BuildScenery {
  return (workshop) => createScenery(workshop, pan);
}

function createScenery(workshop: Workshop, pan: Pan): Scenery {
  const { baker, materials, camera, cast } = workshop;
  const { radius } = pan;
  const kitchen = new Group();
  buildKitchen(kitchen, radius);
  const iron = new Group();
  buildPan(iron, radius);
  const pieces = new Pieces();
  const heat = new Heat(pieces, radius);
  pieces.bake(baker, materials);
  const fire = new Pieces();
  const flames = new Flames(fire, radius);
  fire.bake(baker, materials);
  /** Everything that tilts along. */
  const tilting = new Group();
  tilting.add(materials.createGroup(baker.bake(iron)), pieces.object);
  const gameShot = createRoundShot(radius);
  const burntAt = cast.map((): number | undefined => undefined);
  let tilt = { x: 0, z: 0 };
  let time = 0;
  let wasGlowing = false;

  /** How high the pan is below somebody, because it is not flat. */
  const heightBelow = ({ x, z }: Pick<Pawn, "x" | "z">) =>
    -(x * tilt.x + z * tilt.z) * steepness;

  return {
    objects: [materials.createGroup(baker.bake(kitchen)), fire.object, tilting],
    framing: {
      center: new Vector3(0, 0, -1.5),
      extent: radius + 6,
      lineScale: 1.05,
    },

    shotFor({ phase, pawns, winners }) {
      if (phase === "EXPLAINING") {
        // The explanation covers the left side.
        const { position, target } = gameShot;
        const aside = -0.8 * radius;
        return {
          position: [aside, position[1], position[2] * 1.3],
          target: [aside, 0.6, target[2]],
          pace: 3,
        };
      }
      const winner = pawns[winners[0] ?? -1];
      if (phase === "RANKING" && winner) {
        return {
          position: [winner.x - 0.8, 3, winner.z + 7.4],
          target: [winner.x - 1.6, 0.9, winner.z],
          pace: 2.8,
        };
      }
      return { ...gameShot, pace: 2.4 };
    },

    advance({ step, pawns, phase }, seconds, isCalm) {
      time += seconds;
      tilt = pan.slideAt(step);
      tilting.rotation.set(tilt.z * steepness, 0, -tilt.x * steepness);
      const isOver = phase === "RANKING";
      const warmth = isOver ? 0 : findHeat(step);
      const spots = isOver ? [] : pan.spotsAt(step);
      heat.show({ spots, heat: warmth, step }, seconds, isCalm);
      flames.show(warmth, time, isCalm);
      const glows = !isOver && isGlowing(step);
      if (glows && !wasGlowing && seconds > 0) camera.shake(0.05);
      wasGlowing = glows;
      pawns.forEach((pawn, position) => {
        const isNews =
          pawn.burntAt !== undefined && pawn.burntAt !== burntAt[position];
        burntAt[position] = pawn.burntAt;
        if (isNews && step - (pawn.burntAt ?? 0) < stepsPerSecond) {
          heat.sizzle(pawn.x, pawn.z);
        }
      });
    },

    groundBelow: (pawn) => heightBelow(pawn) + 0.05,

    direct(figure, position, { pawns, step, phase }) {
      const pawn = pawns[position];
      if (!pawn || phase === "RANKING") return false;
      const since = step - (pawn.burntAt ?? -Infinity);
      const isScreaming = pawn.y > 0 && since < screamSteps;
      if (isScreaming) followPawn(figure, pawn, 0, "SHOCK");
      else followPawn(figure, pawn);
      figure.position.y += heightBelow(pawn);
      return true;
    },
  };
}
