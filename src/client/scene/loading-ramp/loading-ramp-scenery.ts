import { Group, MathUtils, Vector3 } from "three";
import {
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
import type {
  BuildScenery,
  Exit,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { Pieces } from "../minigame/pieces.ts";
import { cabZ, roadY, roofY } from "./measures.ts";
import { Platforms } from "./platforms.ts";
import { Trucks } from "./trucks.ts";
import { buildBeam, buildYard, Gates, Signals } from "./yard.ts";

export const fieldOfView = 34;

const { bayWidth, bayDepth } = loadingRamp;

const narrowShot: Shot = { position: [0, 5.6, 12.1], target: [0, 0, -1.15] };
const wideShot: Shot = { position: [0, 6.2, 14.1], target: [0, 0, -0.15] };

/** The whole ramp, between the title and the cards. */
export function createGameShot({ halfWidth }: Pick<Ramp, "halfWidth">): Shot {
  const share = MathUtils.clamp((halfWidth - 5.5) / 1.1, 0, 1);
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

/** So quickly, whoever falls gets away from the edge. */
const slipSeconds = 0.16;
/** So far from an edge, nobody falls through the platform. */
const slipDistance = 0.62;

/** A figure on a truck that drives off. */
interface Trip {
  readonly bay: number;
  /** How far behind the middle of the platform it stands. */
  readonly aside: number;
}

/** Rampensau: a loading ramp in the last hour of the night shift. */
export function buildLoadingRampScenery(ramp: Ramp): BuildScenery {
  return (workshop) => createScenery(workshop, ramp);
}

function createScenery(workshop: Workshop, ramp: Ramp): Scenery {
  const { baker, materials, camera } = workshop;
  const yard = new Group();
  buildYard(yard, ramp);
  const pieces = new Pieces();
  const platforms = new Platforms(pieces, ramp);
  const gates = new Gates(pieces, ramp);
  const signals = new Signals(pieces, ramp);
  const trucks = new Trucks(pieces);
  pieces.bake(baker, materials);
  const beamPlan = new Group();
  buildBeam(beamPlan);
  const beam = materials.createGroup(baker.bake(beamPlan));
  beam.visible = false;
  const gameShot = createGameShot(ramp);
  /** By position. Nothing for whoever only fell on the road. */
  const trips = new Map<number, Trip>();
  /** By position, whose fall ended on the roof of a truck. */
  const roofs = new Map<number, Haul>();
  /** By position, how far somebody slips away from the edge while falling. */
  const slips = new Map<number, { x: number; z: number }>();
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

  return {
    objects: [materials.createGroup(baker.bake(yard)), pieces.object, beam],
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

    takeOut({ figure, position, pawn, seconds }: Exit) {
      if (seconds === 0) {
        // Nobody falls that far away from the ramp, only a truck gets there.
        if (pawn.z > bayDepth / 2 + 0.9) {
          const aside = pawn.z - loadingRamp.farthestRide;
          const bay = ramp.findBay(pawn.x);
          trips.set(position, {
            bay,
            aside: MathUtils.clamp(aside, -2.4, 2.4),
          });
        } else {
          trips.delete(position);
          const isInFront = Math.abs(pawn.z) > bayDepth / 2 - 0.1;
          const roof = isInFront && findRoof(ramp, pawn.x, shownStep);
          if (roof) roofs.set(position, roof);
          else roofs.delete(position);
          slips.set(position, findSlip(pawn, ramp.platformsAt(shownStep)));
          trucks.puff(pawn.x, pawn.z);
          camera.shake(0.04);
        }
      }
      const trip = trips.get(position);
      if (trip) {
        const offset = ramp.offsetAt(trip.bay, shownStep);
        figure.object.visible = offset !== undefined;
        figure.position.set(pawn.x, 0, (offset ?? 0) + trip.aside);
        // Whoever cannot change it anymore can at least wave.
        figure.heading = 0;
        figure.speed = 0;
        figure.perform("CHEER");
        return;
      }
      figure.object.visible = true;
      const isDown = pawn.y <= roadY;
      const roof = roofs.get(position);
      if (roof) {
        const offset = findTruckOffset(roof, shownStep);
        const share = Math.min(1, seconds / slipSeconds);
        const roofZ = (cabZ.from + cabZ.to) / 2 + offset;
        figure.position.set(
          pawn.x,
          Math.max(roofY, pawn.y),
          pawn.z + (roofZ - pawn.z) * share,
        );
        if (pawn.y > roofY - 1) return;
        figure.heading = 0;
        figure.speed = 0;
        figure.perform("CHEER");
        return;
      }
      const slip = slips.get(position) ?? { x: 0, z: 0 };
      const share = Math.min(1, seconds / slipSeconds);
      figure.position.set(
        pawn.x + slip.x * share,
        Math.max(roadY, pawn.y),
        pawn.z + slip.z * share,
      );
      if (!isDown) return;
      figure.heading = 0;
      figure.speed = 0;
      figure.perform("SULK");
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
