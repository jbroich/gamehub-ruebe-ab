import { Group, Vector3 } from "three";
import {
  findSpot,
  isMistake,
  type KresseSaysDetails,
  readAction,
} from "../../../shared/minigames/kresse-says.ts";
import {
  findDirt,
  findShow,
  type Show,
  signSteps,
} from "../../minigames/kresse-says/show.ts";
import type { Coat } from "../figures/coating.ts";
import { Host, type HostPose } from "../host/host.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { Compost, secondsSinceLanding } from "./compost.ts";
import { hostPlace } from "./measures.ts";
import { Sign } from "./sign.ts";
import { buildYard } from "./yard.ts";

export const fieldOfView = 34;

/** After every bucket, somebody looks a bit more like where they come from. */
const coats: readonly Coat[] = [
  { color: "#a58a72" },
  { color: "#826650" },
  { color: "#654c3a" },
];
/** After that, whoever was hit has understood what happened. */
const hurtSeconds = 0.45;
const cheerSteps = 20;

/** Kresse and her sign above the heads, and everybody from head to toe. */
export function createGameShot(figureCount: number): Shot {
  const distance = Math.max(10.9, 7.3 + figureCount * 0.62);
  return { position: [0, 3.05, distance], target: [0, 1.8, 0] };
}

/** Kresse sagt: somebody shouts, and everybody jumps. Or better not. */
export function buildKresseSaysScenery(
  readDetails: () => KresseSaysDetails,
): BuildScenery {
  return (workshop) => createScenery(workshop, readDetails);
}

/** Her pose alone tells whether she means it. */
export function findHostPose(show: Show | undefined): HostPose {
  if (!show) return "TALK";
  const { hasZack, command, result, resultAge, number } = show;
  if (!result) {
    if (hasZack) return "POINT";
    // Bored, or she grins because somebody will fall for it.
    return number % 2 && command ? "LAUGH" : "BORED";
  }
  if (result.verdicts.some(isMistake)) return "LAUGH";
  const isDisappointed = !hasZack || !command;
  return isDisappointed && resultAge < 2 * signSteps ? "SHOCKED" : "BORED";
}

function createScenery(
  { baker, materials, camera }: Workshop,
  readDetails: () => KresseSaysDetails,
): Scenery {
  const { figureCount } = readDetails();
  const yard = new Group();
  buildYard(yard, figureCount);
  const pieces = new Pieces();
  const sign = new Sign(pieces);
  const compost = new Compost(pieces, figureCount);
  pieces.bake(baker, materials);
  const host = new Host(baker, materials);
  host.object.rotation.y = -0.1;
  const gameShot = createGameShot(figureCount);
  let time = 0;
  let isStill = false;
  /** The order that shook the picture last. */
  let shakenBy = -1;

  return {
    objects: [
      materials.createGroup(baker.bake(yard)),
      pieces.object,
      host.object,
    ],
    framing: {
      center: new Vector3(0, 1.6, -0.8),
      extent: 6 + figureCount * 0.8,
      lineScale: 1.1,
    },

    performFor(position, moment) {
      const { phase, pawns, seenStep } = moment;
      const pawn = pawns[position];
      if (!pawn || phase === "RANKING") return undefined;
      const action = readAction(pawn);
      if (action?.command === "DUCK") return { action: "DUCK" };
      if (action?.command === "JUMP") return undefined;
      if (action) {
        const side = action.command === "LEFT" ? 1 : -1;
        const { x } = findSpot(position, figureCount);
        return {
          action: "SURF",
          tilt: side * 0.32 * Math.min(1, 2 * Math.abs(pawn.x - x)),
        };
      }
      const dirt = findDirt(readDetails(), position, seenStep);
      const pain = secondsSinceLanding(dirt.age);
      const show = findShow(readDetails(), seenStep);
      const isWaiting = !show || (show.result && show.resultAge > signSteps);
      if (pain !== undefined && pain < hurtSeconds) {
        return { action: "SHOCK", seconds: pain };
      }
      if (pain !== undefined && show?.result) return { action: "SULK" };
      const verdict = show?.result?.verdicts[position];
      if (verdict === "FIRST" && show && show.resultAge < cheerSteps) {
        return { action: "CHEER" };
      }
      if (phase !== "PLAYING") return undefined;
      return { action: isWaiting ? "LISTEN" : "READY" };
    },

    coatFor(position, { phase, seenStep }) {
      if (phase === "EXPLAINING") return undefined;
      const { count } = findDirt(readDetails(), position, seenStep);
      return coats[Math.min(count, coats.length) - 1];
    },

    shotFor({ phase, winners, pawns }) {
      if (phase === "EXPLAINING") {
        // The explanation covers the left side, so she is on the right.
        return { position: [-1.7, 3, 9.6], target: [-1.5, 1.9, 0], pace: 3 };
      }
      const winner = pawns[winners[0] ?? -1];
      if (phase !== "RANKING" || !winner) return { ...gameShot, pace: 2.6 };
      // The ranking covers the left side, so the winner stands on the right.
      return {
        position: [winner.x - 0.4, 2, winner.z + 6.8],
        target: [winner.x - 0.95, 1.35, winner.z],
        pace: 2.8,
      };
    },

    advance({ phase, seenStep }, seconds, isCalm) {
      time += seconds;
      isStill = isCalm;
      const show =
        phase === "EXPLAINING" ? undefined : findShow(readDetails(), seenStep);
      sign.show(show, time, isCalm);
      const isTalking =
        show !== undefined && !show.result && (show.age < 12 || !!show.command);
      host.perform(findHostPose(show), isTalking && show.commandAge < 14);
      host.advance(seconds, isCalm);
      // With a "Zack!", she jumps off her stool.
      const shout = show?.hasZack && !show.result ? show.age : Infinity;
      const hop =
        isCalm || shout > 9 ? 0 : 0.34 * Math.sin((shout / 9) * Math.PI);
      host.object.position.set(
        hostPlace.x,
        hostPlace.y + Math.max(0, hop),
        hostPlace.z,
      );
      if (show?.hasZack && show.number > shakenBy) {
        shakenBy = show.number;
        camera.shake(0.05);
      }
      compost.advance(seconds);
    },

    dress(figure, position, { phase, seenStep }) {
      const show = findShow(readDetails(), seenStep);
      const isHit = isMistake(show?.result?.verdicts[position]);
      const age = isHit && phase !== "EXPLAINING" ? show?.resultAge : undefined;
      const hasLanded = compost.show(position, figure, age, isStill);
      if (hasLanded) camera.shake(0.06);
    },
  };
}
