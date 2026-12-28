import { Group, Vector3 } from "three";
import { onionTears } from "../../../shared/minigames/onion-tears.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import type {
  Look,
  OnionWatch,
} from "../../minigames/onion-tears/onion-watch.ts";
import type { Moment } from "../../minigames/moment.ts";
import type { Action } from "../figures/animation.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { Drops } from "./drops.ts";
import { EyeFilm } from "./eye-film.ts";
import { Fumes } from "./fumes.ts";
import { Guillotine, type GuillotineState } from "./guillotine.ts";
import { buildKitchen } from "./kitchen.ts";

export const fieldOfView = 32;

/** Close enough to count every vein in both faces. */
export const gameShot: Shot = {
  position: [0, 1.5, 4.75],
  target: [0, 1.17, 0],
};
/** The explanation covers the left side, so both are on the right. */
const introShot: Shot = {
  position: [-0.6, 1.55, 5.2],
  target: [-0.95, 1.08, 0],
};
/** So does the ranking, and nobody wants to miss the loser. */
const rankingShot: Shot = {
  position: [-0.65, 1.45, 4.5],
  target: [-0.8, 0.98, 0],
};

const turnToCamera = 0.95;
/** How much somebody trembles who looks like this, in meters. */
const tremble: Readonly<Record<Look, number>> = {
  0: 0,
  1: 0.002,
  2: 0.006,
  3: 0.014,
  SHUT: 0.004,
  WEEPING: 0.01,
};
/** While it is explained, everybody sees where this leads. */
const demonstration = { steps: 170, cuts: [20, 44, 67, 88] } as const;

/** Zwiebeltränen: a guillotine for onions, and two who look on. */
export function buildOnionTearsScenery(watch: OnionWatch): BuildScenery {
  return (workshop) => createScenery(workshop, watch);
}

function createScenery(workshop: Workshop, watch: OnionWatch): Scenery {
  const { baker, materials, camera, cast } = workshop;
  const kitchen = new Group();
  buildKitchen(kitchen);
  const pieces = new Pieces();
  const guillotine = new Guillotine(pieces);
  const fumes = new Fumes(pieces);
  const drops = new Drops(pieces);
  pieces.bake(baker, materials);
  const films = cast.map((name) => new EyeFilm(workshop, name));
  let time = 0;
  let shakenAt = 0;

  /** The onion as it lies there, also before anything counts. */
  function findState(moment: Moment): GuillotineState {
    if (moment.phase !== "EXPLAINING") {
      return { step: moment.step, cuts: watch.findOnion(moment).cuts };
    }
    const step = (time * stepsPerSecond) % demonstration.steps;
    return { step, cuts: demonstration.cuts };
  }

  function findLook(position: 0 | 1, moment: Moment): Look {
    if (moment.phase === "COUNTDOWN") return 0;
    if (moment.phase !== "EXPLAINING") return watch.findLook(position, moment);
    const { step, cuts } = findState(moment);
    const count = cuts.filter((cut) => cut <= step).length;
    // The second one is a bit better at this, but only a bit.
    const stage = Math.max(0, position === 0 ? count - 1 : count - 2);
    return Math.min(3, stage) as Look;
  }

  return {
    objects: [materials.createGroup(baker.bake(kitchen)), pieces.object],
    framing: { center: new Vector3(0, 1, -0.6), extent: 6, lineScale: 1.15 },
    turnToCamera,

    shotFor({ phase }) {
      if (phase === "EXPLAINING") return { ...introShot, pace: 3 };
      if (phase === "RANKING") return { ...rankingShot, pace: 3.2 };
      return { ...gameShot, pace: 3 };
    },

    direct(figure, position, moment) {
      const seat = position === 0 ? 0 : 1;
      const look = findLook(seat, moment);
      // Even in the end, red eyes stay red eyes.
      films[position]?.show(figure, look);
      if (moment.phase === "RANKING") return false;
      const side = seat === 0 ? -1 : 1;
      const shiver = tremble[look] * Math.sin(time * 61 + position);
      const { homeX, homeZ } = onionTears;
      figure.position.set(side * homeX + shiver, 0, homeZ);
      figure.heading = -side * (Math.PI / 2 - turnToCamera);
      figure.speed = 0;
      figure.perform(findAction(watch, seat, moment));
      return true;
    },

    advance(moment, seconds, isCalm) {
      time += seconds;
      const state = findState(moment);
      guillotine.show(state);
      const cutCount = state.cuts.filter((cut) => cut <= state.step).length;
      fumes.show(time, Math.min(1, 0.2 + cutCount * 0.13), isCalm);
      const looks = [findLook(0, moment), findLook(1, moment)];
      drops.show(time, films, looks);
      const latest = state.cuts.findLast((cut) => cut <= state.step) ?? 0;
      if (moment.phase === "PLAYING" && latest > shakenAt) camera.shake(0.014);
      shakenAt = moment.phase === "PLAYING" ? latest : 0;
    },
  };
}

function findAction(
  watch: OnionWatch,
  position: 0 | 1,
  moment: Moment,
): Action {
  const { result } = watch.findOnion(moment);
  if (!result || moment.phase !== "PLAYING") return "STARE";
  return result.endings[position] === "HELD" ? "CHEER" : "WEEP";
}
