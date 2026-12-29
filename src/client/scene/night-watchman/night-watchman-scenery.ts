import { Group, Vector3 } from "three";
import {
  findBeam,
  isLoud,
  type NightWatchmanDetails,
  nightWatchman,
  watchAt,
} from "../../../shared/minigames/night-watchman.ts";
import { actionOf } from "../figures/follow-pawn.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { buildHall } from "./hall.ts";
import { Loot } from "./loot.ts";
import { Marks } from "./marks.ts";
import { TorchLight } from "./torch-light.ts";
import { Watchman } from "./watchman.ts";

export const fieldOfView = 34;

/** The whole hall, from the gate to the cash box. */
export const gameShot: Shot = {
  position: [-0.18, 7.5, 12.45],
  target: [-0.18, 0.55, -0.1],
};
/** The explanation covers the left side, so he sleeps on the right one. */
const introShot: Shot = {
  position: [0.9, 3, 9],
  target: [-0.15, 1.4, -0.4],
};
const turnToCamera = 0.62;

/** Nachtwächter: a hall full of money, and somebody who should look after it. */
export function buildNightWatchmanScenery(
  readDetails: () => NightWatchmanDetails,
): BuildScenery {
  return (workshop) => createScenery(workshop, readDetails);
}

function createScenery(
  workshop: Workshop,
  readDetails: () => NightWatchmanDetails,
): Scenery {
  const { baker, materials, camera, cast } = workshop;
  const { cover } = readDetails();
  const hall = new Group();
  buildHall(hall, cover);
  const watchman = new Watchman(workshop);
  const light = new TorchLight(workshop);
  const pieces = new Pieces();
  const loot = new Loot(pieces, cast.length);
  const marks = new Marks(pieces, cast.length);
  pieces.bake(baker, materials);
  const glass = new Vector3();
  let time = 0;
  /** The step of the last catch that shook the picture. */
  let shakenIn = 0;

  return {
    objects: [
      materials.createGroup(baker.bake(hall)),
      watchman.object,
      ...light.objects,
      pieces.object,
    ],
    framing: { center: new Vector3(0, 1, 0), extent: 9.5, lineScale: 1.05 },
    turnToCamera,

    performFor(position, { phase, pawns }) {
      const pawn = pawns[position];
      if (!pawn || phase === "RANKING") return undefined;
      const action = actionOf(pawn);
      const isWalking = action === "WALK" || action === "RUN";
      if (isWalking) return { action: isLoud(pawn) ? "RUN" : "SNEAK" };
      // At the gate, nobody has to hide yet. Everywhere else, they freeze.
      const isHiding = pawn.x > nightWatchman.startX + 0.05;
      return action === "STAND" && isHiding ? { action: "SNEAK" } : undefined;
    },

    shotFor({ phase, winners, pawns }) {
      if (phase === "EXPLAINING") return { ...introShot, pace: 3 };
      const winner = pawns[winners[0] ?? -1];
      if (phase !== "RANKING" || !winner) return { ...gameShot, pace: 2.6 };
      // The ranking covers the left side, so the winner stands on the right.
      const x = Math.min(4.4, Math.max(-4.6, winner.x));
      return {
        position: [x - 0.5, 2.3, winner.z + 6.4],
        target: [x - 1.15, 1.15, winner.z],
        pace: 2.8,
      };
    },

    advance({ phase, step, seenStep, pawns }, seconds, isCalm) {
      time += seconds;
      const details = readDetails();
      const { watch, news } = details;
      const caught = news.findLast(
        ({ kind, step }) => kind === "CAUGHT" && step <= seenStep,
      );
      const caughtAt = caught?.step ?? -Infinity;
      if (caughtAt > shakenIn && phase === "PLAYING") {
        camera.shake(0.07);
        shakenIn = caughtAt;
      }
      watchman.advance(watch, seenStep, caughtAt, seconds, isCalm);
      const isOver = phase === "RANKING";
      const beam = isOver ? undefined : findBeam(watch, seenStep);
      light.show(beam, watchman.findGlass(glass), cover);
      const event = watchAt(watch, seenStep);
      const unrest = event.state === "ASLEEP" ? event.unrest : undefined;
      marks.showSleep(watchman, unrest, time, isCalm);
      marks.showAlarm(news, pawns, seenStep);
      marks.showSteps(step > 0 && !isOver ? pawns : [], seconds);
      loot.show(details, isOver ? [] : pawns, turnToCamera, time);
    },

    // Whoever flees jumps over the crates.
    groundBelow: (pawn) =>
      cover.find(
        ({ x, z, halfWidth, halfDepth, height }) =>
          Math.abs(pawn.x - x) <= halfWidth &&
          Math.abs(pawn.z - z) <= halfDepth &&
          height <= pawn.y + 0.01,
      )?.height ?? 0,
  };
}
