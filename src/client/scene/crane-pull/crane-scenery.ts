import { Group, Vector3 } from "three";
import {
  type Beat,
  cranePull,
  type CranePullDetails,
  findHeights,
} from "../../../shared/minigames/crane-pull.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import { findHammer } from "../../minigames/crane-pull/hammer.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { buildScales, Loads } from "./loads.ts";
import { buildDriverFrame, PileDriver } from "./pile-driver.ts";
import { buildQuay } from "./quay.ts";
import { buildRopes, RopeMarks } from "./ropes.ts";

export const fieldOfView = 34;

/**
 * While it is explained, everybody sees how it goes: three blows to pull at, and
 * then the hammer gets stuck.
 */
const lesson: readonly Beat[] = [1, 2, 3, 4].map((blow) => ({
  at: blow * cranePull.slowest,
  from: (blow - 1) * cranePull.slowest,
  isStuck: blow === 4,
}));
const lessonSteps = lesson.length * cranePull.slowest;

/** Longer than any pull takes, for whoever only holds on to the rope. */
const longAgo = 10;

/** Everything from the ground to the beam, and wider for larger teams. */
export function createGameShot(figureCount: number): Shot {
  const distance = figureCount > 4 ? 12.9 : 11.9;
  return { position: [0, 3.1, distance], target: [0, 2.32, 0] };
}
/** The explanation covers the left side, so everything else is on the right. */
const introShot: Shot = {
  position: [-1.3, 2.2, 11.2],
  target: [-2.6, 2.3, 0],
};

/** Kranziehen: two crates, a crane, and a hammer that says when. */
export function buildCraneScenery(
  readDetails: () => CranePullDetails,
): BuildScenery {
  return (workshop) => createScenery(workshop, readDetails);
}

function createScenery(
  { baker, materials, camera, cast }: Workshop,
  readDetails: () => CranePullDetails,
): Scenery {
  const quay = new Group();
  buildQuay(quay);
  buildScales(quay);
  buildDriverFrame(quay);
  buildRopes(quay, cast);
  const pieces = new Pieces();
  const driver = new PileDriver(pieces);
  const loads = new Loads(pieces);
  const marks = new RopeMarks(pieces, cast);
  pieces.bake(baker, materials);
  const gameShot = createGameShot(cast.length);
  let time = 0;
  /** The blow that shook the picture last. */
  let latestBlow = 0;
  const findLesson = () =>
    findHammer(lesson, (time * stepsPerSecond) % lessonSteps);

  return {
    objects: [materials.createGroup(baker.bake(quay)), pieces.object],
    framing: {
      center: new Vector3(0, 2.4, -0.4),
      extent: 10.5,
      lineScale: 1.05,
    },

    performFor(position, { phase, pawns }) {
      const pawn = pawns[position];
      if (!pawn || phase === "RANKING" || pawn.staggerSteps > 0) {
        return undefined;
      }
      if (phase === "EXPLAINING") {
        const { sinceBlow } = findLesson();
        return { action: "HAUL", seconds: sinceBlow / stepsPerSecond };
      }
      const { shoveCoolDownSteps } = pawn;
      const steps = cranePull.pullSteps - shoveCoolDownSteps;
      const isPulling = shoveCoolDownSteps > 1;
      const seconds = isPulling ? steps / stepsPerSecond : longAgo;
      return { action: "HAUL", seconds };
    },

    shotFor({ phase, winners, pawns }) {
      if (phase === "EXPLAINING") return { ...introShot, pace: 3 };
      const places = winners.map((position) => pawns[position]?.x ?? 0);
      const isDecided = winners.length > 0 && winners.length < pawns.length;
      if (phase !== "RANKING" || !isDecided) return { ...gameShot, pace: 2.6 };
      // The ranking covers the left side, so the winners stand on the right.
      const middle = places.reduce((sum, x) => sum + x, 0) / places.length;
      return {
        position: [middle - 1, 1.9, 8.6],
        target: [middle - 2, 1.75, 0.4],
        pace: 2.8,
      };
    },

    advance({ phase, seenStep, pawns }, seconds, isCalm) {
      time += seconds;
      const { beats, verdicts } = readDetails();
      const isLesson = phase === "EXPLAINING";
      const hammer = isLesson ? findLesson() : findHammer(beats, seenStep);
      driver.show(hammer, time, isCalm);
      const blow = seenStep - hammer.sinceBlow;
      if (!isLesson && Number.isFinite(blow) && blow > latestBlow + 1) {
        latestBlow = blow;
        camera.shake(0.045);
      }
      loads.show(findHeights(verdicts, seenStep), seconds);
      marks.show(pawns, (team) => loads.travelOf(team), verdicts, seenStep);
    },
  };
}
