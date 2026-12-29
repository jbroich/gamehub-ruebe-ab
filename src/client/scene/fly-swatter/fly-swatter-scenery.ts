import { type Bone, Group, MathUtils, Vector3 } from "three";
import {
  type Insect,
  isSitting,
} from "../../../shared/minigames/cake-guests.ts";
import {
  type Cake,
  findStands,
  findWay,
  flySwatter,
  readSwatter,
} from "../../../shared/minigames/fly-swatter.ts";
import type { Pawn } from "../../../shared/movement.ts";
import { colorOf } from "../../characters.ts";
import { figureNames } from "../figures/cast.ts";
import type { Action } from "../figures/animation.ts";
import { type Coat, Coating } from "../figures/coating.ts";
import type { Figure } from "../figures/figure.ts";
import { cel } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart } from "../ink/parts.ts";
import { chip, cloud, Debris, puff } from "../minigame/debris.ts";
import { type Shot, stepBack } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { hidePiece, Pieces } from "../minigame/pieces.ts";
import { createBall } from "../shapes/geometries.ts";
import { InsectShow } from "./insects.ts";
import { standY } from "./measures.ts";
import { buildStall } from "./stall.ts";
import { SwatterShow } from "./swatters.ts";
import { TraceShow } from "./traces.ts";

export const fieldOfView = 34;

/** Six stand around a larger cake, so the camera needs a step back. */
const roomFor: Readonly<Record<number, number>> = { 5: 1.13, 6: 1.24 };

export function createGameShot(figureCount: number): Shot {
  const shot: Shot = { position: [0, 11.4, 10.6], target: [0, -0.35, -0.75] };
  return stepBack(shot, roomFor[figureCount] ?? 1);
}

/** What flies into somebody's face after a miss. */
const creamCoat: Coat = { color: "#fff1d6", strength: 1.5, glow: "#5a4c3c" };
/** So long somebody has to wipe their face. */
const wipeSeconds = 1.1;

/** Fliegenklatsche: a cake, a stall, and everybody around it. */
export function buildFlySwatterScenery(cake: Cake): BuildScenery {
  return (workshop) => createScenery(workshop, cake);
}

function createScenery(workshop: Workshop, cake: Cake): Scenery {
  const { baker, materials, cast, own } = workshop;
  const place = new Group();
  buildStall(place, cake);
  const surroundings = materials.createGroup(baker.bake(place));
  const { figureCount } = cake.details;
  const stands = findStands(figureCount);

  const guests = new Pieces();
  const insects = new InsectShow(guests);
  const cloudOfFlies = new CloudShow(guests, cake);
  guests.bake(baker, materials);
  const pieces = new Pieces();
  const colors = cast.map((name) => colorOf(figureNames.indexOf(name)));
  const swatters = new SwatterShow(pieces, colors, colors, own);
  const traces = new TraceShow(pieces);
  const cream = new Debris(pieces, {
    shapes: [
      puff(0.13, "#fff6e2"),
      puff(0.09, "#fbeed6"),
      puff(0.07, "#e88a8a"),
    ],
    count: 42,
    life: 0.75,
    gravity: 13,
    lowest: -Infinity,
  });
  const scraps = new Debris(pieces, {
    shapes: [
      chip(0.05, 0.2, palette.ink, 0.03),
      puff(0.06, "#93a03c"),
      chip(0.14, 0.2, "#c9dcdc", 0.01),
    ],
    count: 30,
    life: 0.6,
    gravity: 12,
    lowest: -Infinity,
  });
  const dust = new Debris(pieces, {
    shapes: [cloud(0.12, "#fff6e2")],
    count: 10,
    life: 0.35,
    gravity: -1,
    size: [0.6, 1.6],
    spin: 0.1,
  });
  pieces.bake(baker, materials);

  const framing = {
    center: new Vector3(0, 0, -0.5),
    extent: cake.halfWidth + 4.5,
    lineScale: 1,
  };
  const coatings = new Map<number, Coating>();
  const strikes = cast.map(() => 0);
  /** For how many more seconds somebody has cream in the face. */
  const dirty = cast.map(() => 0);
  const hand = new Vector3();
  let passed = 0;

  /** How close the next shadow is to an insect, from 0 to 1. */
  function fearOf(insect: Insect, pawns: readonly Pawn[]): number {
    const distances = pawns
      .filter((pawn) => readSwatter(pawn).strike === 0)
      .map((pawn) => findWay(pawn, insect));
    const closest = Math.min(Infinity, ...distances);
    return MathUtils.clamp(1.6 - closest / 0.9, 0, 1);
  }

  /** Whatever flies away when a swatter comes down. */
  function splash(position: number, pawn: Pawn): void {
    const { strike, outcome } = readSwatter(pawn);
    const before = strikes[position] ?? 0;
    strikes[position] = strike;
    const { falls } = flySwatter.strike;
    if (!outcome || before >= falls || strike < falls) return;
    const spot = [pawn.x, 0.1, pawn.z] as const;
    dust.burst(spot, 2, [0, 0.8, 0], 1.2);
    if (outcome === "HIT") scraps.burst(spot, 8, [0, 3.6, 0], 2.6);
    if (outcome === "BLOCKED") {
      scraps.burst([pawn.x, 0.8, pawn.z], 3, [0, 2.4, 0], 2.4);
    }
    if (outcome !== "MISS") return;
    cream.burst(spot, 8, [0, 4.4, 0], 2.6);
    // Straight into the face of whoever did it.
    const stand = stands[position];
    if (!stand) return;
    const seconds = 0.55;
    const [x, z] = [stand.x - pawn.x, stand.z - pawn.z];
    const speed = [x / seconds, 4.6, z / seconds] as const;
    cream.burst(spot, 6, speed, 0.7);
    dirty[position] = wipeSeconds + 0.35;
  }

  function dirtiness(position: number, pawn: Pawn): Coat | undefined {
    const left = dirty[position] ?? 0;
    // It takes a moment until it has arrived there.
    const isDirty = left > 0 && left < wipeSeconds;
    return isDirty || readSwatter(pawn).cream > 0 ? creamCoat : undefined;
  }

  return {
    objects: [surroundings, guests.object, pieces.object],
    framing,
    markerSize: flySwatter.reach / 0.6,
    groundBelow: () => 0.012,

    shotFor: () => ({ ...createGameShot(figureCount), pace: 3 }),

    advance({ pawns, step, seenStep, phase }, seconds) {
      passed = seconds;
      const { details } = cake;
      insects.show(details.insects, seenStep, (insect) =>
        isSitting(insect, seenStep) ? fearOf(insect, pawns) : 0,
      );
      cloudOfFlies.show(phase === "RANKING" ? Infinity : seenStep, seconds);
      traces.show(details, step);
      swatters.advance(seconds);
      pawns.forEach((pawn, position) => splash(position, pawn));
      dirty.forEach((left, position) => {
        dirty[position] = Math.max(0, left - seconds);
      });
      for (const debris of [cream, scraps, dust]) debris.advance(seconds);
    },

    direct(figure, position, moment) {
      const [stand, pawn] = [stands[position], moment.pawns[position]];
      if (!stand || !pawn) return false;
      const coating = coatings.get(position) ?? new Coating(figure, materials);
      coatings.set(position, coating);
      coating.show(dirtiness(position, pawn));
      figure.position.set(stand.x, standY, stand.z);
      figure.heading = Math.atan2(pawn.x - stand.x, pawn.z - stand.z);
      figure.speed = 0;
      if (moment.phase === "RANKING") {
        figure.heading = 0;
        const hasWon = moment.winners.includes(position);
        figure.perform(hasWon ? "CHEER" : "SULK");
      } else figure.perform(...findAction(pawn, dirty[position] ?? 0));
      return true;
    },

    dress(figure: Figure, position, { pawns }) {
      const pawn = pawns[position];
      if (!pawn) return;
      figure.object.updateMatrixWorld(true);
      swatters.show(position, pawn, figure.placeOf("rightHand", hand), passed);
    },
  };
}

/** What somebody does with the end of the pole that is not on the cake. */
function findAction(
  pawn: Pawn,
  dirtyFor: number,
): [action: Action, seconds?: number] {
  const { strike, outcome, swollen } = readSwatter(pawn);
  const { falls } = flySwatter.strike;
  if (swollen > 0) return ["SHOCK"];
  if (outcome === "STUNG") return ["SHOCK"];
  if (outcome === "BLOCKED") return ["STAGGER"];
  if (outcome === "MISS") return dirtyFor > 0.9 ? ["STAGGER"] : ["TUG"];
  if (strike > 0 && strike <= falls + 6) return ["THROW", strike / 30];
  return ["READY"];
}

const dots = 30;

/** In the end, all of them come at once. */
class CloudShow {
  readonly #dots: readonly Bone[];
  readonly #cake: Cake;
  #beat = 0;
  #size = 0;

  constructor(pieces: Pieces, cake: Cake) {
    this.#cake = cake;
    this.#dots = Array.from({ length: dots }, () => {
      const joint = pieces.add((dot) => {
        const body = createBall(0.085, 8, 6);
        addPart(dot, body, cel("#2b2433")).scale.z = 1.5;
        for (const side of [-1, 1]) {
          const wing = createBall(0.075, 6, 4);
          const part = addPart(dot, wing, cel("#c9dcdc"), [
            side * 0.09,
            0.06,
            0,
          ]);
          part.scale.set(1.1, 0.25, 0.7);
          part.castShadow = false;
        }
      });
      hidePiece(joint);
      return joint;
    });
  }

  show(step: number, seconds: number): void {
    const { swarmFrom, duration } = flySwatter;
    this.#beat += seconds;
    const goal = MathUtils.clamp(
      (step - swarmFrom + 30) / (duration - swarmFrom),
      0,
      1,
    );
    this.#size += (goal - this.#size) * (1 - Math.exp(-3 * seconds));
    const { halfWidth, halfDepth } = this.#cake;
    this.#dots.forEach((dot, index) => {
      const isThere = index < this.#size * dots;
      if (!isThere) return hidePiece(dot);
      const speed = 1.2 + ((index * 7) % 5) * 0.22;
      const angle = this.#beat * speed + index * 2.4;
      const reach = 0.55 + 0.4 * Math.sin(this.#beat * 0.9 + index * 1.7);
      // Around the back of the cake, where they hide nobody and nothing.
      dot.position.set(
        Math.cos(angle) * halfWidth * reach,
        2.3 + 0.8 * Math.sin(this.#beat * 2.3 + index) + (index % 4) * 0.25,
        -halfDepth * 0.75 + Math.sin(angle) * halfDepth * 0.55 * reach,
      );
      dot.rotation.set(0, -angle, 0.4 * Math.sin(this.#beat * 30 + index));
      dot.scale.setScalar(1);
    });
  }
}
