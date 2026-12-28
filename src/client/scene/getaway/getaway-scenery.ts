import { type Bone, Group, MathUtils, Vector3 } from "three";
import {
  findJob,
  getaway,
  type Hit,
  type Road,
  sideOfSeat,
  throwerZ,
} from "../../../shared/minigames/getaway.ts";
import { type Pawn, stepsPerSecond } from "../../../shared/movement.ts";
import { headingOf } from "../figures/follow-pawn.ts";
import { seatHeightOf } from "../figures/seat.ts";
import { palette } from "../ink/palette.ts";
import { buildBarrel } from "../minigame/goods.ts";
import { chip, cloud, Debris } from "../minigame/debris.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { hidePiece, Pieces } from "../minigame/pieces.ts";
import { minigameScale } from "../minigame/sizes.ts";
import { Customs } from "./customs.ts";
import {
  blockCount,
  blockLength,
  buildBridge,
  buildEvening,
  buildLeaf,
  buildStreetBlock,
  firstBlockZ,
  wayToBridge,
} from "./street.ts";
import { driverZ, fullStock, Van, vanHeights, vanPaints } from "./van.ts";

export const fieldOfView = 42;

/**
 * From behind, and from so far up that everybody sees both vans, everybody who
 * chases them, and the barrels in between.
 */
const gameShot: Shot = {
  position: [0, 6.9, 14.3],
  target: [0, 0.3, 2.2],
};
/** So many copies of the street are around the camera. */
const copies = 4;
/** The street begins that far behind the vans, so behind the camera. */
const streetFrom = 24;
/** The leaf that goes up begins that far behind the towers of the bridge. */
const hinge = -30;
/** So far everybody still drives after the round, onto the bridge. */
const wayAfterwards = 19;
/** A barrel in somebody's hands is a bit smaller than on the road. */
const heldSize = 0.62;

/** Fluchtwagen: a street, two vans and the whole customs office. */
export function buildGetawayScenery(road: Road): BuildScenery {
  return (workshop) => createScenery(workshop, road);
}

interface Vehicle {
  readonly model: Van;
  heading: number;
  turn: number;
  wasDazed: boolean;
}

function createScenery(workshop: Workshop, road: Road): Scenery {
  const { baker, materials, camera, cast } = workshop;
  const { crews } = road.details;
  const { halfWidth } = road;
  const plan = new Group();
  buildStreetBlock(plan, halfWidth);
  const cellOf = ({ x, z }: Vector3) =>
    `${Math.sign(Math.round(x / 6))} ${Math.round(z / 20)}`;
  const batches = baker.bake(plan, { cellOf });
  const streets = Array.from({ length: copies }, () =>
    materials.createGroup(batches),
  );
  const evening = new Group();
  buildEvening(evening);
  const horizon = materials.createGroup(baker.bake(evening));
  horizon.position.z = -100;
  const crossing = new Group();
  buildBridge(crossing, halfWidth);
  const bridge = materials.createGroup(baker.bake(crossing));

  const pieces = new Pieces();
  const vans: Vehicle[] = vanPaints.map((paint) => ({
    model: new Van(pieces, paint),
    heading: Math.PI,
    turn: 0,
    wasDazed: false,
  }));
  const leaf = pieces.add((part) => buildLeaf(part, halfWidth));
  const customs = new Customs(pieces);
  /** What everybody has in their hands, by position. */
  const held: Bone[] = crews.flat().map(() => pieces.add(buildBarrel));
  const splinters = new Debris(pieces, {
    shapes: [
      chip(0.24, 0.3, palette.blue, 0.03),
      chip(0.18, 0.42, "#dfe6dc"),
      chip(0.12, 0.5, "#2f8f6a"),
      chip(0.2, 0.2, palette.lampCore),
    ],
    count: 64,
    life: 1.1,
    gravity: 15,
  });
  const smoke = new Debris(pieces, {
    shapes: [cloud(0.2, "#a7b3b5"), cloud(0.15, "#c9d2cd")],
    count: 44,
    life: 0.55,
    gravity: -1.8,
    size: [0.5, 2],
    spin: 0.08,
  });
  pieces.bake(baker, materials);

  const framing = { center: new Vector3(0, 0.5, 2), extent: 17, lineScale: 1 };
  let beat = 0;
  /** How much of the way after the round is done, and of the bridge. */
  let afterwards = 0;
  let lift = 0;
  /** Every hit bangs once. */
  let bangedAt = Infinity;

  function showVan(
    vehicle: Vehicle,
    pawn: Pawn,
    team: number,
    seconds: number,
  ) {
    const { model } = vehicle;
    const heading = headingOf(pawn);
    const missing = Math.atan2(
      Math.sin(heading - vehicle.heading),
      Math.cos(heading - vehicle.heading),
    );
    const turned = missing * (1 - Math.exp(-22 * seconds));
    vehicle.heading += turned;
    if (seconds > 0) {
      const goal = turned / seconds;
      vehicle.turn += (goal - vehicle.turn) * (1 - Math.exp(-12 * seconds));
    }
    const { body } = model;
    body.position.set(pawn.x, 0, pawn.z);
    body.rotation.y = vehicle.heading;
    const daze = MathUtils.clamp(pawn.staggerSteps / 9, 0, 1);
    model.show({
      way: beat * getaway.roadSpeed,
      turn: vehicle.turn,
      daze,
      stock: fullStock,
      beat: beat + team * 0.7,
    });
    if (seconds === 0) return;
    const isDazed = pawn.staggerSteps > 0;
    if (isDazed && !vehicle.wasDazed) {
      camera.shake(0.12);
      splinters.burst([pawn.x, 0.7, 2], 8, [0, 4, 4], 2.5);
    }
    const pace = isDazed ? 22 : 5;
    if (Math.floor(beat * pace) !== Math.floor((beat - seconds) * pace)) {
      smoke.burst([pawn.x, 0.3, 2], 1, [0, 0.7, 6], 0.5);
    }
    vehicle.wasDazed = isDazed;
  }

  function bang({ chaser, place }: Hit): void {
    const isTruck = chaser.kind === "TRUCK";
    splinters.burst([place.x, 0.8, place.z - 1.2], 12, [0, 6, 1], 4);
    smoke.burst([place.x, 0.6, place.z - 1], 5, [0, 2, 3], 1.6);
    camera.shake(isTruck ? 0.13 : 0.07);
  }

  return {
    objects: [...streets, horizon, bridge, pieces.object],
    framing,
    markerSize: 0,
    hasOwnTeamRings: () => true,

    shotFor({ phase, winners }) {
      const [winner] = winners;
      if (phase === "RANKING" && winner !== undefined) {
        const { x } = vans[findJob(road.details, winner).team]?.model.body
          .position ?? { x: 0 };
        // From the front, because now everybody turns around.
        return {
          position: [x + 1.2, 3.1, 7.6],
          target: [x - 1.7, 1.6, 0],
          pace: 2.6,
        };
      }
      return { ...gameShot, pace: 4 };
    },

    advance({ pawns, phase, step }, seconds) {
      beat += seconds;
      vans.forEach((vehicle, team) => {
        const pawn = road.vanOf(pawns, team);
        if (pawn) showVan(vehicle, pawn, team, seconds);
      });
      const hits = road.readHits(pawns);
      const isOver = phase === "RANKING";
      customs.show(
        isOver ? [] : road.readChasers(pawns, step),
        hits,
        step,
        beat,
        seconds,
      );
      customs.showBarrels(isOver ? [] : road.readBarrels(pawns, step));
      const latest = Math.max(0, ...hits.map((hit) => hit.step));
      for (const hit of hits) {
        if (seconds > 0 && hit.step > bangedAt) bang(hit);
      }
      bangedAt = latest;

      if (isOver) {
        afterwards += (1 - afterwards) * (1 - Math.exp(-1.6 * seconds));
        lift = Math.min(1, lift + seconds * 0.3);
      }
      const way =
        (Math.max(0, step) * getaway.roadSpeed) / stepsPerSecond +
        afterwards * wayAfterwards;
      const from = Math.floor((way + firstBlockZ - streetFrom) / blockLength);
      streets.forEach((street, index) => {
        // Every copy goes to the next place that is free in front.
        const number = from + ((((index - from) % copies) + copies) % copies);
        street.position.z = way + firstBlockZ - number * blockLength;
        // Beyond the bridge, there is no street anymore.
        street.visible = number < blockCount;
      });
      bridge.position.z = way - wayToBridge;
      leaf.position.set(0, 0.02, way - wayToBridge + hinge);
      leaf.rotation.x = lift * 0.75;
      splinters.advance(seconds);
      smoke.advance(seconds);
    },

    direct(figure, position, { pawns, phase, winners }) {
      const { team, seat } = findJob(road.details, position);
      const vehicle = vans[team];
      const van = road.vanOf(pawns, team);
      const pawn = pawns[position];
      const barrel = held[position];
      const name = cast[position];
      if (!vehicle || !van || !pawn || !name || !barrel) return false;
      const isDriver = seat === 0;
      const { heading, model } = vehicle;
      const hop = model.body.position.y;
      const side = sideOfSeat(seat, crews[team]?.length ?? 2);
      const isOver = phase === "RANKING";
      const lifted = isDriver ? seatHeightOf(name, minigameScale[name]) : 0;
      const height = vanHeights[isDriver ? "DRIVER" : "THROWER"];
      const back = isDriver ? driverZ : throwerZ;
      // Whoever stands on the back leans along with it.
      const slant = Math.sin(heading) * back;
      figure.position.set(van.x + side - slant, height - lifted + hop, back);
      figure.speed = 0;
      hidePiece(barrel);
      if (isOver) {
        const isCheering = winners.includes(position);
        if (isDriver) figure.position.y = vanHeights.THROWER + hop + 0.15;
        figure.heading = 0;
        figure.perform(isCheering ? "CHEER" : "SULK");
        return true;
      }
      if (isDriver) {
        figure.heading = heading;
        figure.perform("DRIVE");
        return true;
      }
      // Whoever throws looks back, and that is right into the camera.
      figure.heading = 0;
      if (van.staggerSteps > 3) {
        figure.perform("STAGGER");
        return true;
      }
      const { coolDown } = getaway.barrel;
      const sinceThrow = (coolDown - pawn.shoveCoolDownSteps) / stepsPerSecond;
      if (pawn.shoveCoolDownSteps > 0 && sinceThrow < 0.4) {
        figure.perform("THROW", sinceThrow);
      } else if (pawn.shoveCoolDownSteps > 0) figure.perform("SURF");
      else {
        // As long as there is a barrel in their hands, they can throw it.
        figure.perform("CARRY");
        const { x, y } = figure.position;
        const reach = 0.5 * minigameScale[name];
        barrel.position.set(x, y + 0.78 * minigameScale[name], back + reach);
        barrel.rotation.set(0, 0, 0);
        barrel.scale.setScalar(heldSize);
      }
      return true;
    },
  };
}
