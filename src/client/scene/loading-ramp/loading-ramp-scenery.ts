import { Group, MathUtils, Vector3 } from "three";
import {
  backZ,
  type Haul,
  loadingRamp,
  type Platform,
  type Ramp,
} from "../../../shared/minigames/loading-ramp.ts";
import { hasFallen, type Pawn } from "../../../shared/movement.ts";
import {
  findRoof,
  findTruckOffset,
} from "../../minigames/loading-ramp/truck-ways.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import { addGroup } from "../ink/parts.ts";
import { emphasizeField } from "../minigame/emphasis.ts";
import type {
  BuildScenery,
  Exit,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Falls } from "../minigame/falls.ts";
import { Pieces } from "../minigame/pieces.ts";
import { stopTumbling } from "../minigame/tumble.ts";
import { cabZ, roadY, roofY } from "./measures.ts";
import { Platforms } from "./platforms.ts";
import { Trucks } from "./trucks.ts";
import { buildBeam, buildYard, Gates, Signals } from "./yard.ts";

export const fieldOfView = 34;

const { bayWidth, bayDepth } = loadingRamp;

const narrowShot: Shot = { position: [0, 5.6, 12.1], target: [0, 0, -1.15] };
const wideShot: Shot = { position: [0, 6.2, 14.15], target: [0, 0, -0.12] };

/** The whole ramp, between the title and the cards. */
export function createGameShot({ halfWidth }: Pick<Ramp, "halfWidth">): Shot {
  const share = Math.max(0, (halfWidth - 5.5) / 1.1);
  const mix = (from: Shot["position"], to: Shot["position"]) =>
    [0, 1, 2].map((axis) =>
      MathUtils.lerp(from[axis] ?? 0, to[axis] ?? 0, share),
    ) as unknown as Shot["position"];
  return {
    position: mix(narrowShot.position, wideShot.position),
    target: mix(narrowShot.target, wideShot.target),
  };
}

/** How quickly the beam follows whoever leads, as a rate. */
const beamPace = 7;

/** So far from an edge, nobody falls through the platform. */
const slipDistance = 0.7;
/** So much room is left between the ramp and the containers next to it. */
const besides = 0.85;
/** Further away than this, a truck has left the picture. */
const outOfSight = 13;

/** Somebody who ended up on the roof of a truck. */
interface Ride {
  readonly haul: Haul;
  readonly x: number;
  readonly z: number;
}

/** So quickly, they land in the middle of it. */
const landingSeconds = 0.3;

/** A figure on a truck that drives off. */
interface Trip {
  readonly bay: number;
  readonly x: number;
  /** How far behind the middle of the platform it stands. */
  readonly aside: number;
}

/** Rampensau: a loading ramp in the last hour of the night shift. */
export function buildLoadingRampScenery(ramp: Ramp): BuildScenery {
  return (workshop) => createScenery(workshop, ramp);
}

function createScenery(workshop: Workshop, ramp: Ramp): Scenery {
  const { baker, materials, camera } = workshop;
  const toneOf = emphasizeField(baker);
  const yard = new Group();
  buildYard(addGroup(yard), ramp);
  const pieces = new Pieces();
  const platforms = new Platforms(pieces, ramp);
  const gates = new Gates(pieces, ramp);
  const signals = new Signals(pieces, ramp);
  const trucks = new Trucks(pieces);
  pieces.bake(baker, materials, toneOf);
  const beamPlan = new Group();
  buildBeam(beamPlan);
  const beam = materials.createGroup(baker.bake(beamPlan));
  beam.visible = false;
  const gameShot = createGameShot(ramp);
  /** By position. Nothing for whoever only fell on the road. */
  const trips = new Map<number, Trip>();
  /** By position, whose fall ended on the roof of a truck. */
  const roofs = new Map<number, Ride>();
  const falls = new Falls(roadY);
  let shownStep = 0;

  function moveBeam(pawns: readonly Pawn[], seconds: number): void {
    const { leader } = ramp;
    const pawn = leader === undefined ? undefined : pawns[leader];
    const isThere = pawn !== undefined && !hasFallen(pawn);
    if (isThere) {
      const share = beam.visible ? 1 - Math.exp(-beamPace * seconds) : 1;
      beam.position.x += (pawn.x - beam.position.x) * share;
      beam.position.z += (pawn.z - beam.position.z) * share;
    }
    beam.visible = isThere;
  }

  /** On a truck, onto the roof of one, or flat onto the road. */
  function startExit(position: number, pawn: Pawn): void {
    trips.delete(position);
    roofs.delete(position);
    // Nobody falls that far away from the ramp, only a truck gets there.
    if (pawn.z > bayDepth / 2 + 0.9) {
      const aside = pawn.z - loadingRamp.farthestRide;
      trips.set(position, {
        bay: ramp.findBay(pawn.x),
        x: pawn.x,
        aside: MathUtils.clamp(aside, -2.4, 2.4),
      });
      return;
    }
    const isInFront = pawn.z > bayDepth / 2 - 0.1;
    const haul = isInFront ? findRoof(ramp, pawn.x, shownStep) : undefined;
    if (haul) {
      roofs.set(position, { haul, x: pawn.x, z: pawn.z });
      return;
    }
    falls.begin(position, pawn, (place) => {
      const slip = findSlip(place, ramp.platformsAt(shownStep));
      const z = Math.max(place.z + slip.z, backZ + slipDistance);
      const mostX = ramp.halfWidth + besides;
      const x = MathUtils.clamp(place.x + slip.x, -mostX, mostX);
      return { x, z };
    });
  }

  return {
    objects: [
      materials.createGroup(baker.bake(yard, { toneOf })),
      pieces.object,
      beam,
    ],
    framing: {
      center: new Vector3(0, 0, 0),
      extent: ramp.halfWidth + 5,
      lineScale: 1.05,
    },

    shotFor({ phase, pawns, winners }) {
      if (phase === "EXPLAINING") {
        // The explanation covers the left side.
        const [, y, z] = gameShot.position;
        return {
          position: [-4.4, y * 0.8, z * 1.12],
          target: [-4, 0.6, gameShot.target[2]],
          pace: 3,
        };
      }
      const winner = pawns[winners[0] ?? -1];
      if (phase === "RANKING" && winner && !hasFallen(winner)) {
        return {
          position: [winner.x - 0.8, 2.4, winner.z + 7.4],
          target: [winner.x - 1.6, 1, winner.z],
          pace: 2.8,
        };
      }
      return { ...gameShot, pace: 2.4 };
    },

    advance({ step, pawns }, seconds, isCalm) {
      shownStep = step;
      platforms.show(ramp, step, isCalm);
      gates.show(pawns, seconds);
      signals.show(ramp, step);
      trucks.show(ramp, step, seconds, isCalm);
      moveBeam(pawns, seconds);
    },

    dress(figure, position, { pawns }) {
      const pawn = pawns[position];
      if (!pawn || hasFallen(pawn)) return;
      stopTumbling(figure);
      falls.forget(position);
    },

    takeOut(exit: Exit) {
      const { figure, position, pawn, seconds } = exit;
      if (seconds === 0) startExit(position, pawn);
      const trip = trips.get(position);
      const roof = roofs.get(position);
      if (!trip && !roof) {
        const place = falls.show(exit);
        if (!place) return;
        trucks.puff(place.x, place.z);
        camera.shake(0.05);
        return;
      }
      // Whoever cannot change it anymore can at least wave.
      figure.heading = 0;
      figure.speed = 0;
      figure.perform("CHEER");
      if (trip) {
        const offset = ramp.offsetAt(trip.bay, shownStep);
        figure.object.visible = offset !== undefined;
        figure.position.set(trip.x, 0, (offset ?? 0) + trip.aside);
      } else if (roof) {
        const offset = findTruckOffset(roof.haul, shownStep);
        const share = Math.min(1, seconds / landingSeconds);
        const z = (cabZ.from + cabZ.to) / 2 + offset;
        const x = ramp.findBayX(roof.haul.bay);
        figure.object.visible = offset < outOfSight;
        figure.position.set(
          roof.x + (x - roof.x) * share,
          roofY * share + 1.6 * share * (1 - share),
          roof.z + (z - roof.z) * share,
        );
      }
    },
  };
}

/** Away from every platform whose edge is too close. */
export function findSlip(
  { x, z }: Pick<Pawn, "x" | "z">,
  platforms: readonly Platform[],
): { x: number; z: number } {
  const slip = { x: 0, z: 0 };
  for (const platform of platforms) {
    const besides = x - platform.x;
    const before = z - platform.z;
    const missingX = bayWidth / 2 + slipDistance - Math.abs(besides);
    const missingZ = bayDepth / 2 + slipDistance - Math.abs(before);
    if (missingX <= 0 || missingZ <= 0) continue;
    // The shorter way out is the one they fell.
    if (missingX < missingZ) slip.x += Math.sign(besides) * missingX;
    else slip.z += Math.sign(before) * missingZ;
  }
  return slip;
}
