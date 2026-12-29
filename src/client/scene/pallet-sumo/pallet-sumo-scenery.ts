import { Group, MathUtils, Vector3 } from "three";
import {
  isWon,
  type Pallet,
  palletSumo,
} from "../../../shared/minigames/pallet-sumo.ts";
import {
  hasFallen,
  type Pawn,
  stepsPerSecond,
} from "../../../shared/movement.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Exit,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { buildBuoy, buildHarbor, buildHook } from "./harbor.ts";
import { waterY } from "./measures.ts";
import { buildPile, PalletScenery } from "./pallet.ts";
import { buildBasin, Splashes, Waves } from "./water.ts";

export const fieldOfView = 34;

/** The whole pallet, with water on all sides of it. */
export const wideShot: Shot = {
  position: [0, 4, 11.2],
  target: [0, 0.55, 0],
};
/** What is left of it in the end. */
export const closeShot: Shot = { position: [0, 3.1, 8.8], target: [0, 0.7, 0] };
/** The explanation covers the left side, so everything else is on the right. */
const introShot: Shot = { position: [-2, 1.9, 7.6], target: [-1.45, 0.95, 0] };

/** Only heads are to be seen of whoever swims. */
const swimmingY = waterY - 1.0;
/** So far from the edge, so that nobody comes up below a plank. */
const swimmingDistance = 1.1;
/** Further away from the winner than this, the picture ends. */
const farthestSwim = 3.3;
/** Compared to the winner, whom the camera follows. Still above the cards. */
const swimmingZ = -0.3;
/** Under water, nobody sees where somebody comes up again. */
const divingSeconds = 0.65;
/** A pawn higher than any jump hangs on the hook, or has just been let go. */
const hookedFrom = 1.5;
const hookRestY = 9;
/** Whoever got the point has seen by then that they did. */
const cheeringFrom = 8;

/** Palettensumo: a pallet on a pile, and a harbor that has seen everything. */
export function buildPalletSumoScenery(pallet: Pallet): BuildScenery {
  return (workshop) => createScenery(workshop, pallet);
}

function createScenery(workshop: Workshop, pallet: Pallet): Scenery {
  const { baker, materials, camera } = workshop;
  const harbor = new Group();
  buildHarbor(harbor);
  buildBasin(harbor);
  buildPile(harbor);
  const pieces = new Pieces();
  const planks = new PalletScenery(pieces);
  const waves = new Waves(pieces);
  const splashes = new Splashes(pieces);
  const hook = pieces.add(buildHook);
  const buoy = pieces.add(buildBuoy);
  pieces.bake(baker, materials);

  const hookGoal = new Vector3(0, hookRestY, 0);
  hook.position.copy(hookGoal);
  let time = 0;
  /** Who has already hit the water since falling off. */
  const divers = new Set<number>();
  /** Where whoever has lost comes up again. */
  const swimmingPlace = { x: 0, z: 0 };

  function moveHook(pawns: readonly Pawn[], seconds: number): void {
    const hooked = pawns.find(({ y }) => y > hookedFrom);
    if (hooked) hookGoal.set(hooked.x, 5.1, hooked.z);
    else hookGoal.y = hookRestY;
    const share = 1 - Math.exp(-(hooked ? 40 : 5) * seconds);
    hook.position.lerp(hookGoal, share);
    hook.rotation.z = Math.sin(time * 2.1) * 0.05;
  }

  function moveBuoy(isCalm: boolean): void {
    const beat = isCalm ? 0 : time;
    buoy.position.set(-6.4, waterY + 0.1 + Math.sin(beat * 1.7) * 0.07, 3.1);
    buoy.rotation.set(
      Math.sin(beat * 1.3) * 0.12,
      0,
      Math.sin(beat * 1.1) * 0.16,
    );
  }

  return {
    objects: [materials.createGroup(baker.bake(harbor)), pieces.object],
    turnToCamera: 0.6,
    framing: { center: new Vector3(0, -0.8, -1), extent: 11.5, lineScale: 1.1 },

    shotFor({ phase, step, pawns, winners }) {
      if (phase === "EXPLAINING") return { ...introShot, pace: 3 };
      const winner = pawns[winners[0] ?? -1];
      if (phase === "RANKING" && winner && !hasFallen(winner)) {
        // The ranking covers the left side. Below the winner, there has to be
        // room for whoever swims.
        return {
          position: [winner.x - 0.4, 2.6, winner.z + 9],
          target: [winner.x - 1.1, -0.15, winner.z],
          pace: 3.2,
        };
      }
      const standing = pawns.filter((pawn) => !hasFallen(pawn));
      const sum = standing.reduce((total, { x }) => total + x, 0);
      const middle = standing.length > 0 ? sum / standing.length : 0;
      const broken = palletSumo.plankCount - pallet.countPlanks(step);
      const share = broken / (palletSumo.plankCount - 1);
      return {
        ...mixShots(wideShot, closeShot, share, middle * 0.45),
        pace: 2,
      };
    },

    performFor(position, { phase, seenStep, pawns }) {
      const interval = pallet.findInterval(seenStep);
      const pawn = pawns[position];
      if (phase !== "PLAYING" || !interval || !pawn) return undefined;
      const { fall, isLast, stepsPast } = interval;
      const isCheering =
        position !== fall.loser &&
        !hasFallen(pawn) &&
        stepsPast >= cheeringFrom &&
        // Then they have to walk back to their place.
        (isLast || stepsPast < palletSumo.repairSteps);
      if (!isCheering) return undefined;
      const seconds = (stepsPast - cheeringFrom) / stepsPerSecond;
      return { action: "CHEER", seconds };
    },

    advance({ step, pawns, winners }, seconds, isCalm) {
      time += seconds;
      const winner = pawns[winners[0] ?? -1];
      if (winner) {
        swimmingPlace.x = findSwimmingX(winner.x, pallet.arenaAt(step));
        swimmingPlace.z = winner.z + swimmingZ;
      }
      planks.show(pallet, step, isCalm, (x, z, size) => {
        splashes.start(x, z, size);
        camera.shake(0.035);
      });
      waves.show(time, isCalm);
      splashes.advance(seconds);
      moveHook(pawns, seconds);
      moveBuoy(isCalm);
    },

    takeOut({ figure, position, pawn, seconds }: Exit) {
      const isUnderWater = pawn.y < waterY - 0.6;
      if (seconds === 0) divers.delete(position);
      if (isUnderWater && !divers.has(position)) {
        divers.add(position);
        if (seconds < divingSeconds) {
          splashes.start(pawn.x, pawn.z, 1.35);
          camera.shake(0.07);
        }
      }
      figure.object.visible = !isUnderWater;
      const { falls } = pallet.details;
      const hasLost = isWon(falls) && falls.at(-1)?.loser === position;
      if (!hasLost || seconds < divingSeconds) return;
      // Comes up again where everybody can enjoy it.
      const rise = MathUtils.smoothstep(
        seconds,
        divingSeconds,
        divingSeconds + 0.35,
      );
      figure.object.visible = true;
      figure.position.set(
        swimmingPlace.x,
        swimmingY - 1.6 * (1 - rise) + Math.sin(time * 2.4) * 0.05,
        swimmingPlace.z,
      );
      figure.heading = -0.35;
      figure.speed = 0;
      figure.perform("SULK");
    },
  };
}

/** Next to the pallet, on the side that is still in the picture. */
export function findSwimmingX(
  winnerX: number,
  { center, halfWidth }: ReturnType<Pallet["arenaAt"]>,
): number {
  const [left, right] = [-1, 1].map(
    (side) => center.x + side * (halfWidth + swimmingDistance),
  ) as [number, number];
  const isRightVisible = right - winnerX <= farthestSwim;
  return isRightVisible || right - winnerX <= winnerX - left ? right : left;
}

function mixShots(from: Shot, to: Shot, share: number, aside: number): Shot {
  const mix = (one: Shot["position"], other: Shot["position"]) =>
    [
      aside,
      MathUtils.lerp(one[1], other[1], share),
      MathUtils.lerp(one[2], other[2], share),
    ] as const;
  return {
    position: mix(from.position, to.position),
    target: mix(from.target, to.target),
  };
}
