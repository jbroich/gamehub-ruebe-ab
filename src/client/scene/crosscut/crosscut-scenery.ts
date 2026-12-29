import { Group, Vector3 } from "three";
import {
  crosscut,
  findCrew,
  findTop,
  readMallet,
  readSaw,
  type Saw,
  teamCount,
  teamOf,
} from "../../../shared/minigames/crosscut.ts";
import type { Moment } from "../../minigames/moment.ts";
import { followPawn } from "../figures/follow-pawn.ts";
import { addGroup } from "../ink/parts.ts";
import { emphasizeField, giveTone } from "../minigame/emphasis.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type { Scenery, Workshop } from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { barnTone, buildBarn } from "./barn.ts";
import { bladeReach, stationOf } from "./measures.ts";
import { buildFinishLine, buildLiftBase, Pumpkin } from "./pumpkin.ts";
import { findBlowSeconds, Rammer } from "./rammer.ts";
import { SawShow } from "./saw-show.ts";
import { Sign } from "./signs.ts";

export const fieldOfView = 32;

/** Both teams, and whoever stands on top of a pumpkin that is almost through. */
export function createGameShot(figureCount: number): Shot {
  return figureCount > 4
    ? { position: [0, 4.7, 12], target: [0, 1.98, -0.2] }
    : { position: [0, 4.3, 10.9], target: [0, 1.42, -0.2] };
}

/**
 * The explanation covers the left third. Both pumpkins are next to it, so that
 * everybody finds themselves and sees how the saws go back and forth.
 */
export const introShot: Shot = {
  position: [-3.25, 4.9, 17],
  target: [-3.25, 1.55, -0.2],
};

/** In seconds. By then, everybody has lifted their arms again. */
const longAgo = 10;

/** How long the one on top needs to get down between both halves, in seconds. */
const dropSeconds = 0.45;

/** Baumsäge: two pumpkins, two saws, and four hands at each of them. */
export function buildCrosscutScenery({
  baker,
  materials,
  camera,
  cast,
  own,
}: Workshop): Scenery {
  const figureCount = cast.length;
  const crews = [0, 1].map((team) => findCrew(team, figureCount));
  const toneOf = emphasizeField(baker);
  const stage = new Group();
  buildBarn(giveTone(addGroup(stage), barnTone));
  buildFinishLine(stage);
  const pieces = new Pieces();
  const stations = crews.map((crew, team) => {
    buildLiftBase(stage, team);
    const { top } = crew;
    const name = top === undefined ? undefined : cast[top];
    return {
      pumpkin: new Pumpkin(pieces, team, crew.top !== undefined),
      show: new SawShow(pieces, team),
      rammer: name && new Rammer(pieces, team, name),
      pinch: 0,
      wasJammed: false,
      secondsApart: 0,
    };
  });
  const ownCrew = own < 0 ? undefined : crews[teamOf(own, figureCount)];
  const sign = ownCrew && new Sign(pieces, own, ownCrew);
  pieces.bake(baker, materials);
  const gameShot = createGameShot(figureCount);
  let time = 0;

  /** While it is explained, everybody sees how the saw goes back and forth. */
  function findSaw(team: number, { phase, pawns }: Moment): Saw {
    const crew = crews[team];
    if (!crew) throw new Error("There are only two teams");
    const saw = readSaw(pawns, crew);
    if (phase !== "EXPLAINING") return saw;
    const angle = time * 3.4 + team;
    return {
      ...saw,
      blade: Math.max(-1, Math.min(1, 1.15 * Math.cos(angle))),
      puller: Math.sin(angle) > 0 ? "LEFT" : "RIGHT",
      speed: 0,
    };
  }

  function isWinner(position: number, { winners }: Moment): boolean {
    return winners.includes(position);
  }

  return {
    objects: [
      materials.createGroup(baker.bake(stage, { toneOf })),
      pieces.object,
    ],
    framing: {
      center: new Vector3(0, 2, -0.4),
      extent: 10.5,
      lineScale: 1.05,
    },
    turnToCamera: 0.4,

    performFor(position, moment) {
      const { phase, pawns } = moment;
      const pawn = pawns[position];
      const team = teamOf(position, figureCount);
      const crew = crews[team];
      if (!pawn || !crew) return undefined;
      if (position === crew.top) {
        const { step } = moment;
        const blow = findBlowSeconds(readMallet(pawn), step - Math.floor(step));
        if (phase !== "RANKING") {
          return { action: "HAUL", seconds: Math.min(longAgo, blow) };
        }
      }
      if (phase === "RANKING") {
        const action = isWinner(position, moment) ? "CHEER" : "SULK";
        return { action, heading: 0 };
      }
      const blade = stations[team]?.show.blade ?? 1;
      const reach = position === crew.left ? 1 + blade : 1 - blade;
      return { action: "SAW", seconds: reach / 2 };
    },

    /** Whoever stood on a pumpkin stands in it, once it has fallen apart. */
    direct(figure, position, moment) {
      const pawn = moment.pawns[position];
      const team = teamOf(position, figureCount);
      const { secondsApart = 0 } = stations[team] ?? {};
      if (!pawn || position !== crews[team]?.top || secondsApart === 0) {
        return false;
      }
      const share = Math.min(1, secondsApart / dropSeconds);
      const table = findTop(1) - crosscut.pumpkinHeight;
      const y = pawn.y + (table - pawn.y) * share * share;
      const action = share < 1 ? "SHOCK" : "CHEER";
      // Between both halves, and not in the one that falls to the back.
      const z = pawn.z * (1 - share);
      followPawn(figure, { ...pawn, y, z }, 0, action);
      return true;
    },

    groundBelow(pawn, { pawns }) {
      const position = pawns.indexOf(pawn);
      const crew = crews.find(({ top }) => top === position);
      if (!crew || position < 0) return 0;
      return findTop(readSaw(pawns, crew).depth);
    },

    shotFor({ phase, winners }) {
      if (phase === "EXPLAINING") return { ...introShot, pace: 3 };
      const isDecided = winners.length > 0 && winners.length < figureCount;
      if (phase !== "RANKING" || !isDecided) return { ...gameShot, pace: 2.6 };
      // The ranking covers the left side, so the winners stand on the right.
      const x = stationOf(teamOf(winners[0] ?? 0, figureCount));
      return {
        position: [x - 1, 3.1, 8.6],
        target: [x - 1.7, 1.5, 0],
        pace: 2.8,
      };
    },

    advance(moment, seconds, isCalm) {
      time += seconds;
      for (let team = 0; team < teamCount; team++) {
        const station = stations[team];
        if (!station) continue;
        const saw = findSaw(team, moment);
        station.pinch +=
          (saw.pinch - station.pinch) * Math.min(1, seconds * 14);
        station.show.show(saw, moment.step, seconds, isCalm);
        station.pumpkin.show(saw, station.pinch, seconds);
        const crew = crews[team];
        const top = moment.pawns[crew?.top ?? -1];
        const { phase, step } = moment;
        if (top) {
          station.rammer?.show(readMallet(top), saw, station.pinch, {
            fraction: step - Math.floor(step),
            seconds,
            isCalm,
            isWorking: phase !== "RANKING",
          });
        }
        if (crew && crew === ownCrew) {
          const x = stationOf(team);
          const bladeX = x + station.show.blade * bladeReach;
          const place = { x, bladeX, topY: findTop(saw.depth) };
          const isShown = phase === "PLAYING" || phase === "COUNTDOWN";
          sign?.show(moment.pawns, saw, place, seconds, isShown);
        }
        const isApart = saw.depth >= 1;
        if (isApart && station.secondsApart === 0) camera.shake(0.09);
        station.secondsApart = isApart ? station.secondsApart + seconds : 0;
        const isJammed = saw.jamSteps > 0;
        if (isJammed && !station.wasJammed) camera.shake(0.04);
        station.wasJammed = isJammed;
      }
    },
  };
}
