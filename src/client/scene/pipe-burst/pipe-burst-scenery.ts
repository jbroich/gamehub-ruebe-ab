import { Group, Vector3 } from "three";
import {
  countWater,
  findTurn,
  loadOf,
  ramSteps,
  readStruggle,
  readSwing,
} from "../../../shared/minigames/pipe-burst.ts";
import type { WaterPlan } from "../../minigames/pipe-burst/pipe-burst.ts";
import type { Coat } from "../figures/coating.ts";
import { emphasizeField } from "../minigame/emphasis.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { buildCellar } from "./cellar.ts";
import { type Measures, measureCellar } from "./measures.ts";
import { Impacts, Pipe, TankWater } from "./waterworks.ts";

export const fieldOfView = 36;

/** From one tank to the other, with the joint in the middle at the front. */
export function findGameShot({ size }: Measures): Shot {
  return {
    position: [0, 7.7 * size, 12 * size],
    target: [0, 1.2 * size, -0.55 * size],
  };
}

const wet: Coat = { color: "#dde8ee", glow: "#0f3a52" };
/** So long, somebody drips. */
const wetSeconds = 1.6;

/** Rohrbruch: one pipe, two tanks, and somebody always gets wet. */
export function buildPipeBurstScenery(plan: WaterPlan): BuildScenery {
  return (workshop) => createScenery(workshop, plan);
}

function createScenery(workshop: Workshop, plan: WaterPlan): Scenery {
  const { baker, materials, camera, cast } = workshop;
  const measures = measureCellar(cast.length);
  const toneOf = emphasizeField(baker);
  const cellar = new Group();
  buildCellar(cellar, measures);
  const pieces = new Pieces();
  const pipe = new Pipe(pieces, measures);
  const tanks = ([1, -1] as const).map((side) => ({
    side,
    water: new TankWater(pieces, side, measures),
  }));
  const impacts = new Impacts(pieces, cast.length);
  pieces.bake(baker, materials);
  const drySince = cast.map(() => wetSeconds);
  const knownRams = cast.map(() => 0);
  let knownLandings = plan.details.landings.length;
  const gameShot = findGameShot(measures);
  const { size, tank } = measures;

  return {
    objects: [
      materials.createGroup(baker.bake(cellar, { toneOf })),
      pieces.object,
    ],
    framing: {
      center: new Vector3(0, 1.4 * size, -0.4 * size),
      extent: 9.4 * size,
      lineScale: 1,
    },
    turnToCamera: 0.5,

    shotFor({ phase, winners, pawns }) {
      const [winner] = winners;
      const isDraw = winners.length === pawns.length;
      if (phase !== "RANKING" || winner === undefined || isDraw) {
        return { ...gameShot, pace: 3 };
      }
      // The ranking covers the left side, so the full tank is on the right.
      const x = winner < pawns.length / 2 ? tank.x : -tank.x;
      return {
        position: [x - 2.2, 4.6, 10.5 * size],
        target: [x - 2.6, 1.7, -1.4 * size],
        pace: 2.4,
      };
    },

    performFor(position, { pawns, phase }) {
      const pawn = pawns[position];
      if (!pawn || phase === "RANKING" || pawn.y > 0) return undefined;
      const { isPushing } = readStruggle(pawn);
      return isPushing && pawn.staggerSteps === 0
        ? { action: "PUSH" }
        : undefined;
    },

    coatFor: (position) =>
      (drySince[position] ?? wetSeconds) < wetSeconds ? wet : undefined,

    advance({ step, pawns }, seconds) {
      const { details } = plan;
      const turn = findTurn(details, step);
      const isRunningIn = turn.state === "GUSHING";
      const pressure = loadOf(isRunningIn ? turn.count - 1 : turn.count);
      pipe.show(readSwing(pawns), turn, Math.max(1, pressure), step);
      for (const { side, water } of tanks) {
        water.show(countWater(details, side, step), seconds);
      }
      pawns.forEach((pawn, position) => {
        const struggle = readStruggle(pawn);
        impacts.show(position, pawn, struggle, ramSteps);
        const isNew = struggle.ramSteps > (knownRams[position] ?? 0);
        knownRams[position] = struggle.ramSteps;
        if (isNew && seconds > 0) {
          camera.shake(0.015 + 0.035 * struggle.ramStrength);
        }
        const dry = drySince[position] ?? wetSeconds;
        drySince[position] = struggle.washSteps > 0 ? 0 : dry + seconds;
      });
      if (turn.count > knownLandings && seconds > 0) camera.shake(0.09);
      knownLandings = turn.count;
    },
  };
}
