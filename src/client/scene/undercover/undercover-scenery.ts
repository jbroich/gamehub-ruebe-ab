import { Group, Vector3 } from "three";
import {
  countBodies,
  createGround,
  findBusyBodies,
  findPrey,
  indexOfBody,
  undercover,
  type UndercoverDetails,
  type UndercoverSecret,
} from "../../../shared/minigames/undercover.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import { colorOf } from "../../characters.ts";
import type { Moment } from "../../minigames/moment.ts";
import {
  findAngry,
  findLook,
  findUnmasking,
  rattleSteps,
} from "../../minigames/undercover/show.ts";
import { figureNames } from "../figures/cast.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { Masks } from "./masks.ts";
import { createGameShot, findHouseZ } from "./measures.ts";
import { NosyNeighbor } from "./neighbor.ts";
import { OwnMarks } from "./own-marks.ts";
import { type Doing, Potatoes } from "./potatoes.ts";
import { buildSquare } from "./square.ts";

export const fieldOfView = 34;

/** So long before somebody dives in again, smoke hides how. */
const smokeSteps = 5;
/** So long, they cannot believe that somebody has found them. */
const shockSeconds = 0.7;
/** Down to the head of the own body, in meters. */
const tagDrop = -0.15;

/** Untergetaucht: a square full of potatoes, and some of them are none. */
export function buildUndercoverScenery(
  readDetails: () => UndercoverDetails,
  readSecret: () => UndercoverSecret | undefined,
): BuildScenery {
  return (workshop) => createScenery(workshop, readDetails, readSecret);
}

function createScenery(
  { baker, materials, camera, cast, own }: Workshop,
  readDetails: () => UndercoverDetails,
  readSecret: () => UndercoverSecret | undefined,
): Scenery {
  const { figureCount } = readDetails();
  const everybody = Array.from({ length: figureCount }, (_, at) => at);
  const square = new Group();
  buildSquare(square, figureCount);
  const pieces = new Pieces();
  const neighbor = new NosyNeighbor(pieces, findHouseZ(figureCount));
  const potatoes = new Potatoes(pieces, countBodies(figureCount));
  const masks = new Masks(pieces, figureCount);
  const ownColor = colorOf(figureNames.indexOf(cast[own] ?? "KNARZ"));
  const marks = new OwnMarks(pieces, ownColor);
  pieces.bake(baker, materials);
  const gameShot = createGameShot(figureCount);
  let time = 0;
  /** Up to which step everything has already burst and smoked. */
  let burstUntil = 0;

  function findProfile(position: number, { seenStep }: Moment) {
    const found = findUnmasking(readDetails(), position, seenStep);
    return found && { ...found, age: seenStep - found.from };
  }

  function listDoings(moment: Moment): (body: number) => Doing {
    const { seenStep, pawns } = moment;
    const details = readDetails();
    const isWatched = (findLook(details, seenStep)?.age ?? 0) > rattleSteps;
    const gone = new Set(
      everybody.flatMap((position) => {
        const { body } = findProfile(position, moment) ?? {};
        return body === undefined ? [] : [body];
      }),
    );
    const angry = findAngry(details, seenStep);
    return (body) => {
      if (gone.has(body)) return { isGone: true };
      const rage = angry.find((one) => one.body === body);
      if (!rage) return { isWatched };
      const [me, enemy] = [
        pawns[indexOfBody(body, figureCount)],
        pawns[rage.by],
      ];
      const heading =
        me && enemy ? Math.atan2(enemy.x - me.x, enemy.z - me.z) : 0;
      return { rage: { age: rage.age, heading } };
    };
  }

  /** Everything that happens once, in the moment in which it is to be seen. */
  function burst({ seenStep, pawns }: Moment): void {
    const isNew = (step: number) =>
      step > burstUntil && step <= seenStep && step > seenStep - 10;
    for (const { position, from, until } of readDetails().unmasked) {
      const pawn = pawns[position];
      if (!pawn) continue;
      if (isNew(from)) {
        masks.burst(pawn.x, pawn.z);
        camera.shake(0.07);
      }
      if (isNew(until - smokeSteps)) masks.puff(pawn.x, pawn.z);
    }
    burstUntil = Math.max(burstUntil, seenStep);
  }

  return {
    objects: [materials.createGroup(baker.bake(square)), pieces.object],
    framing: {
      center: new Vector3(0, 0.6, -0.4),
      extent: createGround(figureCount).halfWidth + 2.6,
      lineScale: 0.95,
    },

    /** Whoever has a mask is not there, and the page does not tell why. */
    direct(figure, position, moment) {
      if (moment.phase === "RANKING") return false;
      if (findProfile(position, moment)) return false;
      const pawn = moment.pawns[position];
      if (pawn) figure.position.set(pawn.x, pawn.y, pawn.z);
      figure.speed = 0;
      figure.perform("STAND");
      figure.object.visible = false;
      return true;
    },

    performFor(position, moment) {
      const found = findProfile(position, moment);
      if (!found) return undefined;
      const seconds = found.age / stepsPerSecond;
      const { blows } = readDetails();
      const isPunished = blows.some(
        ({ step, by, victim }) =>
          step === found.from && by === position && victim === undefined,
      );
      if (isPunished) return { action: "PELTED", heading: 0 };
      return seconds < shockSeconds
        ? { action: "SHOCK", seconds, heading: 0 }
        : { action: "SULK", heading: 0 };
    },

    /** Potatoes are not as tall as the gang, whoever is in there. */
    raiseTag: (position, moment) =>
      findProfile(position, moment) ? 0 : tagDrop,

    shotFor({ phase }) {
      if (phase !== "EXPLAINING") return { ...gameShot, pace: 3 };
      const [x, y, z] = gameShot.position;
      // The explanation covers the left side.
      return { position: [x - 2, y, z], target: [-2, 0.4, 0], pace: 3 };
    },

    advance(moment, seconds, isCalm) {
      time += seconds;
      const { seenStep, step, pawns } = moment;
      const details = readDetails();
      const look = findLook(details, seenStep);
      neighbor.show(
        look && { age: look.age, length: look.until - look.from },
        time,
        isCalm,
      );
      const crowd = pawns.slice(figureCount);
      potatoes.show(crowd, seconds, listDoings(moment));
      burst(moment);
      const angry = findAngry(details, seenStep).flatMap(({ body, age }) => {
        const pawn = crowd[body];
        return pawn ? [{ x: pawn.x, z: pawn.z, age }] : [];
      });
      masks.showAngers(angry, isCalm);
      for (const position of everybody) {
        const pawn = pawns[position];
        const found = findProfile(position, moment);
        masks.showHalves(
          position,
          found && pawn && { x: pawn.x, z: pawn.z, age: found.age },
        );
      }
      masks.advance(seconds);

      const secret = readSecret();
      const busy = findBusyBodies(details, step);
      const isHidden =
        secret !== undefined &&
        !busy.has(secret.body) &&
        step < undercover.duration;
      const prey = isHidden ? findPrey(crowd, secret.body, busy) : undefined;
      marks.show(
        isHidden ? crowd[secret.body] : undefined,
        crowd[prey ?? -1],
        step - (secret?.since ?? 0),
        time,
        isCalm,
      );
    },
  };
}
