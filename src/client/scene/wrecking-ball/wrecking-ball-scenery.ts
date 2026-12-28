import { Group, MathUtils, Vector3 } from "three";
import {
  type Ball,
  findClearStep,
  findSwing,
  swings,
} from "../../../shared/minigames/wrecking-ball.ts";
import { hasFallen, type Pawn } from "../../../shared/movement.ts";
import { cloud, Debris, chip } from "../minigame/debris.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Exit,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { Iron } from "./iron.ts";
import { yardY } from "./measures.ts";
import { PayPacket } from "./pay-packet.ts";
import { Shadow } from "./shadow.ts";
import { buildSite } from "./site.ts";

export const fieldOfView = 34;

/** The whole roof, between the title and the cards. */
export function createGameShot(halfWidth: number): Shot {
  const extra = halfWidth - 5.4;
  return {
    position: [0, 5.7 + 0.42 * extra, 12.1 + 1.95 * extra],
    target: [0, 0, -0.7 + extra],
  };
}

/** How somebody flies: sideways and up, in meters per second. */
const flight = { along: 5.5, up: 9, gravity: 17, spin: 11 } as const;

interface Flight {
  readonly x: number;
  readonly z: number;
  readonly wayX: number;
  readonly wayZ: number;
  readonly heading: number;
}

/** Abrissbirne: a container on a building site, and nobody at the controls. */
export function buildWreckingBallScenery(ball: Ball): BuildScenery {
  return (workshop) => createScenery(workshop, ball);
}

function createScenery(workshop: Workshop, ball: Ball): Scenery {
  const { baker, materials, camera } = workshop;
  const site = new Group();
  buildSite(site, ball.halfWidth);
  const strokes = new Pieces();
  const shadow = new Shadow(strokes, ball.halfWidth);
  strokes.bake(baker, materials);
  const pieces = new Pieces();
  const iron = new Iron(pieces);
  const payPacket = new PayPacket(pieces);
  const dust = new Debris(pieces, {
    shapes: [
      cloud(0.2, "#d8cdb8"),
      chip(0.16, 0.1, "#c9502a"),
      cloud(0.16, "#b5a894"),
      chip(0.2, 0.08, "#e9dcc0"),
    ],
    count: 28,
    life: 0.9,
    gravity: 5,
    size: [0.7, 1.2],
    lowest: yardY,
  });
  pieces.bake(baker, materials);
  const gameShot = createGameShot(ball.halfWidth);
  /** By position, how everybody flies who was hit. */
  const flights = new Map<number, Flight>();
  let shownStep = 0;

  function startFlight(position: number, pawn: Pawn): void {
    const place = ball.placeAt(shownStep);
    const lane = ball.findLane(findSwing(shownStep));
    const way = lane
      ? { x: lane.to.x - lane.from.x, z: lane.to.z - lane.from.z }
      : { x: 1, z: 0 };
    const length = Math.hypot(way.x, way.z);
    const heading = Math.atan2(pawn.facingX, pawn.facingZ);
    flights.set(position, {
      x: pawn.x,
      z: pawn.z,
      wayX: way.x / length,
      // To the front, nobody would see where they went.
      wayZ: Math.min(0.1, way.z / length),
      heading,
    });
    const isThere = Math.abs(place.x - pawn.x) < 5;
    // Behind them, so that everybody sees who it was.
    iron.strike(pawn.x, 1.3, pawn.z - 0.5, isThere ? 1 : 0.8);
    dust.burst([pawn.x, 0.8, pawn.z], 7, [0, 2.6, 0.6], 2.4);
    camera.shake(0.16);
  }

  return {
    objects: [
      materials.createGroup(baker.bake(site)),
      strokes.object,
      pieces.object,
    ],
    framing: {
      center: new Vector3(0, -1, -1.5),
      extent: ball.halfWidth + 7,
      lineScale: 1.05,
    },

    shotFor({ phase, pawns, winners }) {
      if (phase === "EXPLAINING") {
        // The explanation covers the left side.
        const [, y, z] = gameShot.position;
        return {
          position: [-4.2, y * 0.85, z * 1.12],
          target: [-3.8, 0.6, gameShot.target[2]],
          pace: 3,
        };
      }
      const winner = pawns[winners[0] ?? -1];
      if (phase === "RANKING" && winner && !hasFallen(winner)) {
        return {
          position: [winner.x - 0.8, 2.6, winner.z + 7.4],
          target: [winner.x - 1.6, 1, winner.z],
          pace: 2.8,
        };
      }
      return { ...gameShot, pace: 2.4 };
    },

    advance({ step, pawns }, seconds, isCalm) {
      shownStep = step;
      const swing = findSwing(step);
      const isClear = step >= findClearStep(swing);
      const before = isClear ? swing : swings[swing.number - 1];
      // The first shadow is there before the game begins.
      shadow.show(ball, step, before ? findClearStep(before) : -30);
      iron.show(ball, step, seconds);
      dust.advance(seconds);
      const { packet } = ball.details;
      payPacket.show(packet, pawns, { step, seconds, isCalm });
    },

    takeOut({ figure, position, pawn, seconds }: Exit) {
      if (seconds === 0) startFlight(position, pawn);
      const way = flights.get(position);
      if (!way) {
        figure.object.visible = false;
        return;
      }
      const { along, up, gravity, spin } = flight;
      const y = up * seconds - (gravity / 2) * seconds ** 2;
      figure.object.visible = y > yardY;
      figure.position.set(
        way.x + way.wayX * along * seconds,
        y,
        way.z + way.wayZ * along * seconds,
      );
      const angle = way.heading + spin * seconds;
      figure.place(figure.position, MathUtils.euclideanModulo(angle, 6.2832));
    },
  };
}
