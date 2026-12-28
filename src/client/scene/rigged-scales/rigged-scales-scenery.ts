import { Group, Vector3 } from "three";
import {
  countPoints,
  createScalesPawns,
  findRound,
  isFilling,
  isRevealed,
  type RiggedScalesDetails,
} from "../../../shared/minigames/rigged-scales.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { ropePlaces } from "../minigame/rope-places.ts";
import { Goods } from "./goods.ts";
import { scaleX } from "./measures.ts";
import { Scales } from "./scales.ts";
import { buildShop } from "./shop.ts";

export const fieldOfView = 32;

/** In the middle of a pull, with the rope all the way down. */
const pulledSeconds = 0.1;
/** Longer than any pull takes, for whoever only holds on to the rope. */
const longAgo = 10;

/**
 * As close as possible, but everybody has to be in the picture, and the flags on
 * top of the dials below the order that hangs in front of them.
 */
export function createGameShot(figureCount: number): Shot {
  const distance = Math.max(10.5, 1.95 * figureCount + 0.9);
  const middle = scaleX / 2;
  return {
    position: [middle, 2.3, distance],
    target: [middle, 1.68 - 0.02 * figureCount, 0],
  };
}

/** Falsche Waage: a row of scales, and none of them can be trusted. */
export function buildScalesScenery(
  readDetails: () => RiggedScalesDetails,
): BuildScenery {
  return (workshop) => createScenery(workshop, readDetails);
}

function createScenery(
  { baker, materials, cast }: Workshop,
  readDetails: () => RiggedScalesDetails,
): Scenery {
  const { figureCount } = readDetails();
  const places = createScalesPawns(figureCount).map(({ x, z }, position) => {
    const name = cast[position] ?? "KNARZ";
    const rope = ropePlaces[name];
    return { x, rope: { x: x + rope.x, z: z + rope.z } };
  });
  const columns = places.map(({ x }) => x);
  const shop = new Group();
  buildShop(shop, columns);
  // Together they would be more than one skeleton can hold.
  const pieces = new Pieces();
  const scales = new Scales(pieces, places);
  pieces.bake(baker, materials);
  const heaps = new Pieces();
  const goods = new Goods(heaps, columns);
  heaps.bake(baker, materials);
  const gameShot = createGameShot(figureCount);
  let time = 0;

  return {
    objects: [
      materials.createGroup(baker.bake(shop)),
      pieces.object,
      heaps.object,
    ],
    framing: {
      center: new Vector3(0, 1.6, 0),
      extent: 5 + figureCount,
      lineScale: 1.05,
    },

    performFor(position, { phase, pawns, winners }) {
      const pawn = pawns[position];
      if (!pawn) return undefined;
      if (phase === "RANKING") {
        return { action: winners.includes(position) ? "CHEER" : "SULK" };
      }
      const isBusy = isFilling(pawn);
      return { action: "HAUL", seconds: isBusy ? pulledSeconds : longAgo };
    },

    shotFor({ phase, winners, pawns }) {
      if (phase === "EXPLAINING") {
        // The explanation covers the left side, the last scale is on the right.
        const last = columns.at(-1) ?? 0;
        return {
          position: [last - 1.1, 1.9, 6.4],
          target: [last - 1.35, 1.6, 0],
          pace: 3,
        };
      }
      const winner = pawns[winners[0] ?? -1];
      if (phase !== "RANKING" || !winner) return { ...gameShot, pace: 2.6 };
      // The ranking covers the left side, so the winner stands on the right.
      return {
        position: [winner.x - 0.5, 1.8, 6.3],
        target: [winner.x - 0.8, 1.4, 0],
        pace: 2.8,
      };
    },

    advance({ step, seenStep, pawns }, seconds, isCalm) {
      time += seconds;
      const { rounds, results } = readDetails();
      const round = findRound(rounds, step) ?? rounds[0];
      if (!round) return;
      const number = rounds.indexOf(round);
      const isOver = isRevealed(round, seenStep);
      const known = results.slice(0, isOver ? number + 1 : number);
      const points = countPoints(known, figureCount);
      pawns.forEach((pawn, position) => {
        const result = {
          isOver,
          isWinner: results[number]?.winners.includes(position) ?? false,
          points: points[position] ?? 0,
        };
        scales.show(position, pawn, round, result, time, seconds, isCalm);
        goods.show(position, pawn, round, scales.tiltOf(position), time);
      });
    },
  };
}
