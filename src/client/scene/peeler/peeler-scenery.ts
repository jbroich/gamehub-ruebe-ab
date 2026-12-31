import { Group, Vector3 } from "three";
import {
  createPeelerPawns,
  findPeelerRound,
  findRoller,
  findWorth,
  isAlarmed,
  peeler,
  type PeelerDetails,
  stepsOutside,
  sumGains,
} from "../../../shared/minigames/peeler.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import { findOwnImpact } from "../../minigames/peeler/impact.ts";
import type { Moment } from "../../minigames/moment.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { buildKitchen } from "./kitchen.ts";
import { buildMachineBody, PeelingRoller } from "./machine.ts";
import { findHalfWidth } from "./measures.ts";
import { Peelings } from "./peelings.ts";

export const fieldOfView = 32;

/** After that, whoever was peeled has understood what happened. */
const hurtSeconds = 0.5;

/** As close as possible, but the whole roller has to be in the picture. */
export function createGameShot(figureCount: number): Shot {
  const distance = Math.max(7.9, 2 * findHalfWidth(figureCount) * 1.02 + 1.9);
  return {
    position: [0, 3.35, distance],
    target: [0, 1.12, 0.3],
  };
}

/** Schälmaschine: many hands, one roller, and nobody wants to go first. */
export function buildPeelerScenery(
  readDetails: () => PeelerDetails,
): BuildScenery {
  return (workshop) => createScenery(workshop, readDetails);
}

function createScenery(
  { baker, materials, camera, cast }: Workshop,
  readDetails: () => PeelerDetails,
): Scenery {
  const { figureCount } = readDetails();
  const places = createPeelerPawns(figureCount).map(({ x }) => x);
  const kitchen = new Group();
  buildKitchen(kitchen, figureCount);
  buildMachineBody(kitchen, places);
  const pieces = new Pieces();
  const roller = new PeelingRoller(pieces, figureCount);
  const peelings = new Peelings(pieces, places, cast);
  pieces.bake(baker, materials);
  const gameShot = createGameShot(figureCount);
  let time = 0;
  /** The blow that shook the picture last. */
  let latestImpact = 0;

  /** Since when the roller has the hand of somebody, in seconds. */
  function findPain(position: number, { pawns, seenStep }: Moment) {
    const { rounds, moves, results } = readDetails();
    const impact = findOwnImpact(rounds, moves, seenStep);
    const pawn = pawns[position];
    if (impact === Infinity || !pawn) return undefined;
    const round = findPeelerRound(rounds, seenStep);
    const result = round && results[rounds.indexOf(round)];
    // Until the server has decided it, everybody only knows what they saw.
    const isPeeled = result
      ? result.peeled.includes(position)
      : stepsOutside(pawn) === 0;
    return isPeeled ? (seenStep - impact) / stepsPerSecond : undefined;
  }

  return {
    objects: [materials.createGroup(baker.bake(kitchen)), pieces.object],
    // Nobody sees the ground behind the machine.
    markerSize: 0,
    framing: {
      center: new Vector3(0, 1.4, 0),
      extent: 5 + figureCount,
      lineScale: 1.05,
    },

    performFor(position, moment) {
      const { phase, pawns, winners, seenStep } = moment;
      const pawn = pawns[position];
      if (!pawn) return undefined;
      if (phase === "RANKING") {
        return { action: winners.includes(position) ? "CHEER" : "SULK" };
      }
      const pain = findPain(position, moment);
      if (pain !== undefined) {
        if (pain > hurtSeconds) return { action: "SULK" };
        return { action: "SHOCK", seconds: pain };
      }
      if (stepsOutside(pawn) === 0) return { action: "REACH" };
      const { rounds, results } = readDetails();
      const round = findPeelerRound(rounds, seenStep);
      const isOver = round?.endsAt !== undefined && seenStep >= round.endsAt;
      const result = isOver ? results[rounds.indexOf(round)] : undefined;
      const isBravest = result?.bravest.includes(position) ?? false;
      return { action: isBravest ? "CHEER" : "STAND" };
    },

    shotFor({ phase, winners, pawns }) {
      if (phase === "EXPLAINING") {
        // The explanation covers the left side, so the end is on the right.
        const last = places.at(-1) ?? 0;
        return {
          position: [last - 0.9, 2.7, 7],
          target: [last - 1.3, 1.2, 0.3],
          pace: 3,
        };
      }
      const winner = pawns[winners[0] ?? -1];
      if (phase !== "RANKING" || !winner) return { ...gameShot, pace: 2.6 };
      // The ranking covers the left side, so the winner stands on the right.
      return {
        position: [winner.x - 0.5, 2.1, 6.8],
        target: [winner.x - 0.9, 1.25, 0.2],
        pace: 2.8,
      };
    },

    advance(moment, seconds, isCalm) {
      time += seconds;
      const { phase, seenStep, pawns } = moment;
      const { rounds, moves, results } = readDetails();
      const round = findPeelerRound(rounds, seenStep) ?? rounds[0];
      if (!round) return;
      const number = rounds.indexOf(round);
      const isOver = round.endsAt !== undefined && seenStep >= round.endsAt;
      const impact = findOwnImpact(rounds, moves, seenStep);
      const height = findHeight(moves, impact, seenStep);
      const before = findRoller(moves, seenStep - 1);
      const speed = (before - findRoller(moves, seenStep)) / peeler.strikeSpeed;
      const until = Math.min(seenStep, impact, round.endsAt ?? Infinity);
      const worth = phase === "PLAYING" ? findWorth(round, until) : 0;
      const isAlarm = impact === Infinity && isAlarmed(moves, seenStep);
      roller.show(height, speed, worth, time, seconds, { isCalm, isAlarm });
      if (Number.isFinite(impact) && impact > latestImpact + 1) {
        latestImpact = impact;
        camera.shake(0.08);
      }
      const known = results.slice(0, isOver ? number + 1 : number);
      const gains = sumGains(known, figureCount);
      for (const position of pawns.keys()) {
        peelings.showPeel(position, findPain(position, moment));
        peelings.showCash(position, gains[position] ?? 0);
      }
    },
  };
}

/** After it has hit, the roller goes back up on its own. */
function findHeight(
  moves: PeelerDetails["moves"],
  impact: number,
  seenStep: number,
): number {
  if (impact === Infinity) return findRoller(moves, seenStep);
  const seconds = (seenStep - impact) / stepsPerSecond;
  return Math.min(1, Math.max(0, (seconds - 0.35) * 1.1));
}
