import { Group, Vector3 } from "three";
import {
  fryingPan as rules,
  type Pan,
  isGlowing,
} from "../../../shared/minigames/frying-pan.ts";
import {
  hasFallen,
  type Pawn,
  stepsPerSecond,
} from "../../../shared/movement.ts";
import { findHeat } from "../../minigames/frying-pan/flat-picture.ts";
import type { Coat } from "../figures/coating.ts";
import type { Figure } from "../figures/figure.ts";
import { followPawn } from "../figures/follow-pawn.ts";
import { cloud, Debris } from "../minigame/debris.ts";
import type {
  BuildScenery,
  Exit,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { createRoundShot } from "../minigame/round-shot.ts";
import { minigameScale } from "../minigame/sizes.ts";
import { stopTumbling, tumble } from "../minigame/tumble.ts";
import { buildPan, Flames, Heat } from "./iron.ts";
import { buildKitchen } from "./kitchen.ts";
import { buildPass, findPlate, plateY } from "./pass.ts";

export const fieldOfView = 34;

/** How far the pan tilts, as an angle, for a slide of one meter per second. */
const steepness = 0.05;
/** So long, somebody screams. */
const screamSteps = 0.55 * stepsPerSecond;

/** Nobody has to count blisters: raw, singed, black, and well done. */
const coats: readonly (Coat | undefined)[] = [
  undefined,
  { color: "#94735c" },
  { color: "#54464a" },
  { color: "#3f3234" },
];
/** For a moment, before everybody sees what is left. */
const flash: Coat = { color: "#ffa648", strength: 2.4 };
const flashSteps = 0.16 * stepsPerSecond;
/** Whoever is black smokes, one cloud after the other. */
const secondsPerCloud = 0.24;

/** From the pan onto the plate, in seconds and meters. */
const service = { seconds: 1.1, height: 3.4, turns: 2 } as const;
/** Whatever stays in the pan for too long gets smaller. */
const shrunkTo = 0.62;

/** Bratfett: a pan as large as a room, on a stove as large as a street. */
export function buildFryingPanScenery(pan: Pan): BuildScenery {
  return (workshop) => createScenery(workshop, pan);
}

function createScenery(workshop: Workshop, pan: Pan): Scenery {
  const { baker, materials, camera, cast } = workshop;
  const { radius } = pan;
  const kitchen = new Group();
  buildKitchen(kitchen, radius);
  buildPass(kitchen, radius, cast.length);
  const iron = new Group();
  buildPan(iron, radius);
  const pieces = new Pieces();
  const heat = new Heat(pieces, radius);
  const smoke = new Debris(pieces, {
    shapes: [cloud(0.17, "#3d3538"), cloud(0.13, "#5a5054")],
    count: 36,
    life: 1.1,
    gravity: -1.5,
    size: [0.5, 1.5],
    lowest: -9,
  });
  pieces.bake(baker, materials);
  const fire = new Pieces();
  const flames = new Flames(fire, radius);
  fire.bake(baker, materials);
  /** Everything that tilts along. */
  const tilting = new Group();
  tilting.add(materials.createGroup(baker.bake(iron)), pieces.object);
  const gameShot = createRoundShot(radius);
  const figures = new Map<number, Figure>();
  const burntAt = cast.map((): number | undefined => undefined);
  let tilt = { x: 0, z: 0 };
  /** Where the middle of whoever is served is at the moment. */
  const middle = new Vector3();
  let sinceCloud = 0;
  let time = 0;
  let wasGlowing = false;

  /** How high the pan is below somebody, because it is not flat. */
  const heightBelow = ({ x, z }: Pick<Pawn, "x" | "z">) =>
    -(x * tilt.x + z * tilt.z) * steepness;

  /** Up in a bow, head over heels, and onto the own plate. */
  function serve({ figure, position, pawn, seconds }: Exit): void {
    const plate = findPlate(position, cast.length, radius);
    const share = seconds / service.seconds;
    const size = 1 - (1 - shrunkTo) * Math.min(1, share);
    const name = cast[position];
    if (name) figure.object.scale.setScalar(minigameScale[name] * size);
    if (share >= 1) {
      stopTumbling(figure);
      // It gives way for a moment, and then nothing ever moves again.
      figure.position.set(plate.x, plateY, plate.z);
      figure.heading = 0;
      figure.perform("SULK");
      return;
    }
    const from = 0.85 + heightBelow(pawn);
    middle.set(
      pawn.x + (plate.x - pawn.x) * share,
      from + plateY * share + 4 * service.height * share * (1 - share),
      pawn.z + (plate.z - pawn.z) * share,
    );
    figure.perform("SHOCK", seconds);
    tumble(figure, middle, 0, -service.turns * 2 * Math.PI * share);
  }

  function letSmoke(figures: Iterable<Vector3>): void {
    for (const { x, y, z } of figures) {
      smoke.burst([x, y + 1.3, z], 1, [0, 1.1, 0], 0.5);
    }
  }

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

    coatFor(position, { pawns, step }) {
      const { burntAt = -Infinity, blisters = 0 } = pawns[position] ?? {};
      const isFlashing = step - burntAt < flashSteps && step >= burntAt;
      return isFlashing ? flash : coats[blisters];
    },

    takeOut: serve,

    advance({ step, pawns, phase }, seconds, isCalm) {
      time += seconds;
      sinceCloud += seconds;
      if (sinceCloud > secondsPerCloud && !isCalm) {
        sinceCloud %= secondsPerCloud;
        letSmoke(
          pawns.flatMap((pawn, position) => {
            const { blisters = 0 } = pawn;
            const place = figures.get(position)?.position;
            return place && blisters >= rules.mostBlisters - 1 ? [place] : [];
          }),
        );
      }
      smoke.advance(seconds);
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
      figures.set(position, figure);
      const pawn = pawns[position];
      if (!pawn || hasFallen(pawn)) return false;
      stopTumbling(figure);
      if (phase === "RANKING") return false;
      const since = step - (pawn.burntAt ?? -Infinity);
      const isScreaming = pawn.y > 0 && since < screamSteps;
      if (isScreaming) followPawn(figure, pawn, 0, "SHOCK");
      else followPawn(figure, pawn);
      figure.position.y += heightBelow(pawn);
      return true;
    },
  };
}
