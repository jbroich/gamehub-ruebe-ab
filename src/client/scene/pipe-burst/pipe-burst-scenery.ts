import { Group, Vector3 } from "three";
import {
  dockOf,
  findSpout,
  isRunningOut,
  isWashed,
  joints,
  readNetwork,
  readPushed,
} from "../../../shared/minigames/pipe-burst.ts";
import type { WaterPlan } from "../../minigames/pipe-burst/pipe-burst.ts";
import type { Coat } from "../figures/coating.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { buildCellar } from "./cellar.ts";
import { Pipe, Spout, Supply } from "./waterworks.ts";

export const fieldOfView = 36;

/** Everything from one tank to the other. */
export const gameShot: Shot = {
  position: [0, 8.2, 11.25],
  target: [0, 0.2, -0.64],
};
/** The explanation covers the left side, so the own tank is on the right. */
const introShots: readonly [Shot, Shot] = [
  { position: [-6, 6.4, 11.6], target: [-6.6, 0.6, -0.8] },
  { position: [2.2, 6.4, 11.6], target: [2.6, 0.6, -0.8] },
];

const wet: Coat = { color: "#dde8ee", glow: "#0f3a52" };
/** So long, somebody drips. */
const wetSeconds = 1.4;

/** Rohrbruch: three pipes, two leaking tanks and wet feet. */
export function buildPipeBurstScenery(plan: WaterPlan): BuildScenery {
  return (workshop) => createScenery(workshop, plan);
}

function createScenery(workshop: Workshop, plan: WaterPlan): Scenery {
  const { baker, materials, camera, cast } = workshop;
  const cellar = new Group();
  buildCellar(cellar);
  const pieces = new Pieces();
  const pipes = joints.map((_, pipe) => new Pipe(pieces, pipe));
  const spout = new Spout(pieces);
  const supplies = ([0, 1] as const).map((team) => new Supply(pieces, team));
  pieces.bake(baker, materials);
  const drySince = cast.map(() => wetSeconds);
  const knownDocks = joints.map(() => 0);

  return {
    objects: [materials.createGroup(baker.bake(cellar)), pieces.object],
    framing: { center: new Vector3(0, 1, -0.3), extent: 9.6, lineScale: 1 },
    turnToCamera: 0.5,

    shotFor({ phase, winners, pawns }, own) {
      if (phase === "EXPLAINING") {
        const team = own < pawns.length / 2 ? 0 : 1;
        return { ...introShots[team], pace: 3 };
      }
      const [winner] = winners;
      const isDraw = winners.length === pawns.length;
      if (phase !== "RANKING" || winner === undefined || isDraw) {
        return { ...gameShot, pace: 3 };
      }
      // The ranking covers the left side, so the full tank is on the right.
      const x = winner < pawns.length / 2 ? -7 : 5.4;
      return {
        position: [x - 0.6, 5, 9.6],
        target: [x - 1, 0.9, -0.6],
        pace: 2.4,
      };
    },

    performFor(position, { pawns, phase, step }) {
      const pawn = pawns[position];
      if (!pawn || phase !== "PLAYING" || pawn.y > 0) return undefined;
      if (isWashed(pawn)) {
        // The arms flail for as long as the water does not let go.
        return { action: "STAGGER", seconds: 0.14 + 0.07 * Math.sin(step) };
      }
      const isPushing = readPushed(pawn) !== undefined;
      return isPushing ? { action: "PUSH" } : undefined;
    },

    coatFor: (position) =>
      (drySince[position] ?? wetSeconds) < wetSeconds ? wet : undefined,

    advance({ step, pawns }, seconds, isCalm) {
      const network = readNetwork(pawns);
      const { place, pipe, next } = findSpout(plan.details, step);
      pipes.forEach((one, index) => {
        one.show(network, step, index === pipe);
      });
      spout.show(place, pipe, next, step, isCalm);
      for (const supply of supplies) supply.show(network, step, seconds);
      pawns.forEach((pawn, position) => {
        const dry = drySince[position] ?? wetSeconds;
        drySince[position] = isWashed(pawn) ? 0 : dry + seconds;
      });
      // A heavy pipe lands with a thud, but only if it matters.
      joints.forEach((_, index) => {
        const dock = dockOf(network.swings[index] ?? 0);
        if (dock === knownDocks[index]) return;
        knownDocks[index] = dock;
        const isWet = isRunningOut(network.waters[index] ?? 0);
        if (dock !== 0 && isWet && seconds > 0) camera.shake(0.035);
      });
    },
  };
}
