import { Group, Vector3 } from "three";
import type { Pair } from "../../../shared/minigames/duel.ts";
import { feint } from "../../../shared/minigames/feint.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import {
  type Choreography,
  choreograph,
  findAdvance,
  findBeat,
  sceneSpeed,
  type Stunt,
} from "../../minigames/feint/choreography.ts";
import type { FeintWatch } from "../../minigames/feint/feint-watch.ts";
import type { Moment } from "../../minigames/moment.ts";
import type { Action } from "../figures/animation.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { Crowd, excitementOf } from "./crowd.ts";
import { Impacts, type Mark } from "./impacts.ts";
import { type Loss, Teeth } from "./teeth.ts";
import { buildYard } from "./yard.ts";

export const fieldOfView = 32;

/** Both from head to toe, and room for their cards on both sides. */
export const gameShot: Shot = {
  position: [0, 1.55, 6.1],
  target: [0, 0.95, 0],
};
/** As soon as something happens, everybody leans forward. */
const actionShot: Shot = {
  position: [0, 1.45, 5.5],
  target: [0, 0.98, 0],
};
/** The explanation covers the left side, so both are on the right. */
const introShot: Shot = {
  position: [-0.9, 1.5, 6.4],
  target: [-1.35, 1.05, 0],
};

/** The ranking covers the left side, and nobody wants to miss the loser. */
const rankingShot: Shot = {
  position: [-0.7, 1.45, 5.6],
  target: [-0.85, 0.95, 0],
};

const actions: Readonly<Record<Stunt, Action>> = {
  STRIKE: "SHOVE",
  BLOCK: "BLOCK",
  FEINT: "FEINT",
  HIT: "STAGGER",
  GUARD: "GUARD",
  DOZE: "STAND",
};
/** So far, both turn away from each other so that everybody sees their faces. */
const turnToCamera = 0.8;
/** After the last blow of all, both understand that this was it. */
const rejoicingAfter = 0.6;
/** Where a blow lands, between the face and the fist. */
const impactReach = 0.42;
const impactY = 1.08;

/** Finte: a ring behind the market, two fighters and a crowd without manners. */
export function buildFeintScenery(watch: FeintWatch): BuildScenery {
  return (workshop) => createScenery(workshop, watch);
}

function createScenery(
  { baker, materials, camera }: Workshop,
  watch: FeintWatch,
): Scenery {
  const yard = new Group();
  buildYard(yard);
  const pieces = new Pieces();
  const crowd = new Crowd(pieces);
  const teeth = new Teeth(pieces);
  const impacts = new Impacts(pieces);
  pieces.bake(baker, materials);
  let time = 0;
  /** The latest impact that everybody has felt. */
  let shakenAt = 0;

  return {
    objects: [materials.createGroup(baker.bake(yard)), pieces.object],
    framing: { center: new Vector3(0, 1, -1.5), extent: 8.5, lineScale: 1.1 },
    turnToCamera,

    shotFor(moment) {
      const { phase } = moment;
      if (phase === "EXPLAINING") return { ...introShot, pace: 3 };
      if (phase === "RANKING") return { ...rankingShot, pace: 3.2 };
      const isInAction = watch.findScene(moment) !== undefined;
      return isInAction
        ? { ...actionShot, pace: 7 }
        : { ...gameShot, pace: 2.5 };
    },

    direct(figure, position, moment) {
      if (moment.phase === "RANKING") return false;
      const side = position === 0 ? -1 : 1;
      const scene = watch.findScene(moment);
      const part = scene?.choreography.parts[position === 0 ? 0 : 1];
      const beat = part && findBeat(part, scene.seconds);
      const advance = part ? findAdvance(part, scene.seconds) : 0;
      figure.position.set(side * (feint.homeX - advance), 0, 0);
      figure.heading = -side * (Math.PI / 2 - turnToCamera);
      figure.speed = 0;
      // Whoever is hit flies backwards.
      figure.course = Math.PI;
      const { winner } = watch.details;
      const last = scene?.choreography.impacts.at(-1)?.at ?? 0;
      const joy = scene ? scene.seconds - last - rejoicingAfter : 0;
      if (winner !== undefined && joy > 0) {
        figure.perform(position === winner ? "CHEER" : "SULK", joy);
        return true;
      }
      const seconds = beat && scene.seconds - beat.at;
      figure.perform(actions[beat?.stunt ?? "GUARD"], seconds);
      return true;
    },

    advance(moment, seconds, isCalm) {
      time += seconds;
      const { marks, losses, latest } = describeBlows(watch, moment);
      impacts.show(marks);
      teeth.show(losses);
      if (latest && latest.step > shakenAt && latest.secondsAgo < 0.2) {
        camera.shake(latest.loss > 0 ? 0.03 + 0.03 * latest.loss : 0.03);
      }
      shakenAt = Math.max(shakenAt, latest?.step ?? 0);
      const isCheering = moment.phase === "RANKING";
      const blow = latest?.loss ? excitementOf(latest.secondsAgo) : 0;
      crowd.show(time, isCheering ? 0.6 : blow, isCalm);
    },
  };
}

/** Everything that has landed so far, and what is still to be seen of it. */
function describeBlows({ details }: FeintWatch, { seenStep }: Moment) {
  const marks: Mark[] = [];
  const losses: Pair<Loss[]> = [[], []];
  let latest: { step: number; secondsAgo: number; loss: number } | undefined;
  for (const exchange of details.log) {
    const choreography: Choreography = choreograph(exchange);
    const seconds = (seenStep - exchange.step) / stepsPerSecond;
    for (const { at, target, loss, isBlocked } of choreography.impacts) {
      const secondsAgo = seconds - at / sceneSpeed;
      if (secondsAgo < 0) continue;
      const side = target === 0 ? -1 : 1;
      const part = choreography.parts[target === 0 ? 0 : 1];
      const x = side * (feint.homeX - findAdvance(part, at));
      const size = isBlocked ? 0.85 : 0.75 + 0.25 * loss;
      const markX = x - side * impactReach;
      marks.push({
        x: markX,
        y: impactY,
        seconds: secondsAgo,
        size,
        isBlocked,
      });
      losses[target === 0 ? 0 : 1].push({ x, secondsAgo, count: loss });
      const step = exchange.step + (at / sceneSpeed) * stepsPerSecond;
      latest = { step, secondsAgo, loss };
    }
  }
  const visible = marks.filter(({ seconds }) => seconds < 1);
  return { marks: visible, losses, latest };
}
