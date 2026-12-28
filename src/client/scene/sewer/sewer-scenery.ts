import { type Bone, Vector3 } from "three";
import type { Canal } from "../../../shared/minigames/sewer.ts";
import type { Pawn } from "../../../shared/movement.ts";
import type { Moment } from "../../minigames/moment.ts";
import type { Action } from "../figures/animation.ts";
import { figureNames } from "../figures/cast.ts";
import { actionOf } from "../figures/follow-pawn.ts";
import { flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, layDown } from "../ink/parts.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Exit,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { createPanel } from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { Course } from "./course.ts";
import { Covers } from "./covers.ts";
import { Lights } from "./lights.ts";
import { farthestAhead, period, waterY } from "./measures.ts";
import { Obstacles } from "./obstacles.ts";
import { Spray } from "./spray.ts";
import { Tunnel } from "./tunnel.ts";

export const fieldOfView = 36;

/**
 * From behind and above, so that everybody sees early what is coming. The last
 * row is right above the cards, and the widest canal still fits.
 */
export const gameShot: Shot = {
  position: [0, 4.35, 10.25],
  target: [0, 0.85, -2.6],
};

/** The explanation covers the left side, so the gang waits on the right. */
function createIntroShot(halfWidth: number): Shot {
  const size = halfWidth / 3;
  return {
    position: [-1.9 * size, 2.1 * size, 1 + 6.6 * size],
    target: [-1.75 * size, 1.35, -3],
  };
}

/** In a bend, everybody looks to where it leads. */
const bendView = 0.9;
const streakCount = 26;
/** From here on, nothing of a figure that went under is left to see. */
const sinkSeconds = 1.1;

/** Kanalratte: a canal, some covers and everything that floats towards them. */
export function buildSewerScenery(canal: Canal): BuildScenery {
  return (workshop) => createScenery(workshop, canal);
}

function createScenery(workshop: Workshop, canal: Canal): Scenery {
  const { halfWidth } = canal;
  const { baker, materials, camera, cast } = workshop;
  const course = new Course(canal, farthestAhead + period);
  const tunnel = new Tunnel(workshop, halfWidth);
  const pieces = new Pieces();
  const obstacles = new Obstacles(pieces, halfWidth);
  const characters = cast.map((name) => figureNames.indexOf(name));
  const covers = new Covers(pieces, characters);
  const spray = new Spray(pieces);
  const streaks = new Streaks(pieces, halfWidth);
  pieces.bake(baker, materials);
  const lights = new Lights(workshop);
  const introShot = createIntroShot(halfWidth);
  /** How fast everybody was thrown back a moment ago. */
  let thrown: readonly number[] = [];
  let secondsSinceEnd = 0;

  return {
    objects: [tunnel.object, pieces.object, ...lights.objects],
    framing: {
      center: new Vector3(0, 0.5, -3),
      extent: 9 + halfWidth,
      lineScale: 1.1,
    },

    shotFor({ phase, winners, pawns, step }) {
      if (phase === "EXPLAINING") return { ...introShot, pace: 3 };
      const [winner] = winners;
      const pawn = winner === undefined ? undefined : pawns[winner];
      if (phase === "RANKING" && pawn) {
        // The ranking covers the left side, so the winner stands on the right.
        return {
          position: [pawn.x - 0.6, 2.1, pawn.z + 6.2],
          target: [pawn.x - 1.3, 1.25, pawn.z - 1],
          pace: 2.8,
        };
      }
      const bend = canal.bendAt(canal.distanceAt(Math.floor(step)) + 16);
      const [x, y, z] = gameShot.target;
      return {
        position: gameShot.position,
        target: [x + bend * bendView, y, z],
        pace: 2.6,
      };
    },

    performFor(position, moment) {
      const pawn = moment.pawns[position];
      return pawn && { action: findAction(pawn, moment) };
    },

    advance({ phase, pawns, step }, seconds, isCalm) {
      const distance = canal.distanceAt(step);
      secondsSinceEnd = phase === "RANKING" ? secondsSinceEnd + seconds : 0;
      course.follow(distance);
      tunnel.show(course, distance);
      obstacles.show(canal.obstaclesAt(step), course, step, secondsSinceEnd);
      covers.show(pawns, step, isCalm);
      streaks.show(distance, isCalm);
      lights.show(course, distance);
      pawns.forEach((pawn, position) => {
        const before = thrown[position] ?? 0;
        if (pawn.velocityZ <= before || seconds === 0) return;
        // Beside the head, where no pipe hides it.
        spray.flash(pawn.x + 0.55, 1.75, pawn.z + 0.35);
        spray.splash(pawn.x, pawn.z, 9, 1);
        camera.shake(isCalm ? 0 : 0.05);
      });
      thrown = pawns.map(({ velocityZ }) => velocityZ);
      spray.advance(seconds);
    },

    groundBelow: () => 0.02,

    takeOut({ figure, position, pawn, seconds }: Exit) {
      const { x, z } = pawn;
      if (seconds === 0) {
        spray.flash(x + 0.55, 1.75, z + 0.35);
        spray.splash(x, z, 34, 2.4);
        camera.shake(0.1);
      }
      figure.object.visible = seconds < sinkSeconds;
      // The ride goes on, and the broth is as fast as it wants to be.
      figure.position.set(
        x,
        2.6 * seconds - 5.4 * seconds ** 2,
        z + 2.6 * seconds,
      );
      covers.lose(position, pawn, seconds, 9);
    },
  };
}

/** Nobody walks in here. Whoever has nothing else to do surfs. */
function findAction(pawn: Pawn, { phase }: Moment): Action {
  const action = actionOf(pawn);
  if (action === "FALL" || action === "STAGGER" || action === "SHOVE") {
    return action;
  }
  if (pawn.isDucking) return "DUCK";
  if (action === "JUMP") return action;
  return phase === "RANKING" ? "STAND" : "SURF";
}

/** Strokes on the water that rush past, as in every drawing of a fast ride. */
class Streaks {
  readonly #streaks: { joint: Bone; x: number; start: number; pace: number }[];

  constructor(pieces: Pieces, halfWidth: number) {
    const { between } = createRandom(9);
    this.#streaks = Array.from({ length: streakCount }, () => {
      const length = between(0.7, 2.2);
      const joint = pieces.add((streak) => {
        const paint = flat(palette.bone, { isPulledForward: true });
        layDown(addDecal(streak, createPanel(0.035, length), paint));
      });
      const reach = halfWidth - 0.2;
      return {
        joint,
        x: between(-reach, reach),
        start: between(0, range),
        pace: between(1.1, 1.5),
      };
    });
  }

  /** In calm times, they lie on the water like everything else. */
  show(distance: number, isCalm: boolean): void {
    for (const { joint, x, start, pace } of this.#streaks) {
      const moved = start + distance * (isCalm ? 1 : pace);
      joint.position.set(x, waterY + 0.02, nearest - range + (moved % range));
    }
  }
}

/** Where the streaks begin and end, always on the straight part. */
const nearest = 8;
const range = 15;
