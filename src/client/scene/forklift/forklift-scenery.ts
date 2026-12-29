import { type Bone, Group, Vector3 } from "three";
import {
  countAll,
  type CrateYard,
  findRole,
  forklift,
  seats,
} from "../../../shared/minigames/forklift.ts";
import { goods } from "../../../shared/minigames/track.ts";
import type { Pawn } from "../../../shared/movement.ts";
import { placeOn, speedsOf } from "../../../shared/vehicle.ts";
import type { FigureName } from "../figures/cast.ts";
import type { Figure } from "../figures/figure.ts";
import { followPawn, headingOf } from "../figures/follow-pawn.ts";
import { seatHeightOf } from "../figures/seat.ts";
import { flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart } from "../ink/parts.ts";
import { chip, cloud, Debris } from "../minigame/debris.ts";
import { emphasizeField } from "../minigame/emphasis.ts";
import { buildCrate } from "../minigame/goods.ts";
import { type Shot, stepBack } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { hidePiece, Pieces } from "../minigame/pieces.ts";
import { minigameScale } from "../minigame/sizes.ts";
import { createBall } from "../shapes/geometries.ts";
import { buildLoadingYard, scoreY, wallZ, yardTone } from "./loading-yard.ts";
import { carPaints, Forklift, seatHeights } from "./truck.ts";

export const fieldOfView = 33;

/** The whole yard. It leans a bit to where the own forklift is. */
export function createGameShot(x: number): Shot {
  return {
    position: [x * 0.12, 11.2, 15.2],
    target: [x * 0.1, 0.35, 0],
  };
}
/** The explanation covers the left side, so the camera looks past it. */
const introShot: Shot = {
  position: [0.4, 3.1, 10.2],
  target: [1.7, 1.25, 0],
};
const turnToCamera = 0.5;
/** How quickly a crate gets to where it belongs, as a rate. */
const cratePace = 16;
/** Whatever has to go further than this flies there, in meters. */
const leastFlight = 1.1;
const flightSeconds = 0.45;
const flightHeight = 1.7;
/** In somebody's hands, a crate looks smaller, or nobody would see who it is. */
const handSize = 0.8;

/** Staplerfahrer: a loading yard, two forklifts and what both want. */
export function buildForkliftScenery(yard: CrateYard): BuildScenery {
  return (workshop) => createScenery(workshop, yard);
}

interface Car {
  readonly model: Forklift;
  way: number;
  heading: number;
  turn: number;
  load: number | undefined;
}

function createScenery(workshop: Workshop, yard: CrateYard): Scenery {
  const { baker, materials, camera, cast } = workshop;
  const place = new Group();
  buildLoadingYard(place, yard);
  const { halfWidth, halfDepth } = yard;
  const toneOf = emphasizeField(baker, {
    isInField: ({ x, z }) =>
      Math.abs(x) <= halfWidth && Math.abs(z) <= halfDepth,
    surroundings: yardTone,
  });
  const surroundings = materials.createGroup(baker.bake(place, { toneOf }));

  const pieces = new Pieces();
  const cars: Car[] = carPaints.map((paint, team) => ({
    model: new Forklift(pieces, paint),
    way: 0,
    heading: team === 0 ? Math.PI / 2 : -Math.PI / 2,
    turn: 0,
    load: undefined,
  }));
  const crateCount = countAll(yard.details.crews.flat().length);
  const crates = Array.from({ length: crateCount }, () =>
    pieces.add(buildCrate),
  );
  const lamps = createLamps(pieces, crateCount);
  // With six figures, the yard is wider.
  const distance = 1 + 0.8 * (yard.halfWidth / forklift.halfWidth - 1);
  const splinters = new Debris(pieces, {
    shapes: [
      chip(0.1, 0.42, palette.plank),
      chip(0.14, 0.3, palette.palePlank),
      chip(0.08, 0.5, palette.darkPlank),
    ],
    count: 30,
    life: 1,
    gravity: 16,
  });
  const dust = new Debris(pieces, {
    shapes: [cloud(0.12, "#a9bfae"), cloud(0.09, "#c3d0b8")],
    count: 26,
    life: 0.42,
    gravity: -1.4,
    size: [0.5, 1.5],
    spin: 0.1,
  });
  pieces.bake(baker, materials);

  const { crate } = forklift;
  const size = new Vector3(
    crate.half / goods.crate.halfWidth,
    crate.height / goods.crate.height,
    crate.half / goods.crate.halfDepth,
  );
  const goals = crates.map(() => new Vector3());
  /** Crates that somebody has just thrown into the store. */
  const flights = crates.map(() => ({ from: new Vector3(), age: Infinity }));
  let beat = 0;
  let isPlaced = false;

  function showCar(car: Car, pawn: Pawn, fork: number, seconds: number): void {
    const { ahead, aside } = speedsOf(pawn);
    const heading = headingOf(pawn);
    const missing = Math.atan2(
      Math.sin(heading - car.heading),
      Math.cos(heading - car.heading),
    );
    const turned = isPlaced ? missing * (1 - Math.exp(-24 * seconds)) : missing;
    car.heading += turned;
    if (seconds > 0) {
      const goal = turned / seconds;
      car.turn += (goal - car.turn) * (1 - Math.exp(-10 * seconds));
    }
    car.way += ahead * seconds;
    const { body } = car.model;
    body.position.set(pawn.x, 0, pawn.z);
    body.rotation.y = car.heading;
    car.model.show({ way: car.way, speed: ahead, turn: car.turn, fork, beat });
    const isSkidding = Math.abs(aside) > 1 || Math.abs(car.turn) > 2.2;
    const isDue = Math.floor(beat * 7) !== Math.floor((beat - seconds) * 7);
    if (isSkidding && isDue && Math.abs(ahead) > 2) {
      const back = placeOn(pawn, -0.8);
      dust.burst([back.x, 0.12, back.z], 1, [0, 0.5, 0], 0.5);
    }
  }

  return {
    objects: [surroundings, pieces.object],
    framing: {
      center: new Vector3(0, 0.5, 0),
      extent: 14.5 * distance,
      lineScale: 0.95,
    },
    // Whoever sits on a forklift is easy to find.
    markerSize: 1.15,
    // Below a forklift, only half of a ring would be visible.
    hasOwnTeamRings: (position) =>
      findRole(yard.details, position).role !== "CARRIER",

    shotFor({ phase, pawns, winners }, own) {
      if (phase === "EXPLAINING") return { ...introShot, pace: 3 };
      const driverOf = (position: number) =>
        pawns[
          yard.details.crews[findRole(yard.details, position).team]?.[0] ?? 0
        ];
      const [winner] = winners;
      if (phase === "RANKING" && winner !== undefined) {
        const car = driverOf(winner);
        const [x, z] = [car?.x ?? 0, car?.z ?? 0];
        return {
          position: [x * 0.8 + 0.6, 3.4, z + 8.2],
          target: [x * 0.8 - 1.7, 1.4, z - 0.5],
          pace: 2.6,
        };
      }
      const x = own < 0 ? 0 : (driverOf(own)?.x ?? 0);
      return { ...stepBack(createGameShot(x), distance), pace: 2.4 };
    },

    advance({ pawns }, seconds) {
      beat += seconds;
      const state = yard.readState(pawns);
      for (const { id, x, z } of state.crates) {
        const [goal, flight, joint] = [goals[id], flights[id], crates[id]];
        if (!goal || !flight || !joint) continue;
        const { x: fromX, z: fromZ } = joint.position;
        const isFar = Math.hypot(x - fromX, z - fromZ) > leastFlight;
        const isNew = goal.x !== x || goal.z !== z || goal.y > 0;
        goal.set(x, 0, z);
        if (isPlaced && isNew && isFar) {
          flight.from.copy(joint.position);
          flight.age = 0;
        }
      }
      yard.details.crews.forEach(([driver = 0], team) => {
        const [car, pawn, fork] = [
          cars[team],
          pawns[driver],
          state.forks[team],
        ];
        if (!car || !pawn || !fork) return;
        showCar(car, pawn, fork.height, seconds);
        const { load } = fork;
        if (load !== undefined) {
          const facing = {
            facingX: Math.sin(car.heading),
            facingZ: Math.cos(car.heading),
          };
          const { ahead } = forklift.fork;
          const { x, z } = placeOn({ ...pawn, ...facing }, ahead);
          goals[load]?.set(x, fork.height + 0.05, z);
        } else if (car.load !== undefined && pawn.staggerSteps > 0) {
          camera.shake(0.05);
        }
        car.load = load;
      });
      state.hands.forEach((load, team) => {
        const carrier = pawns[yard.details.crews[team]?.[2] ?? -1];
        if (load === undefined || !carrier) return;
        const { x, z } = placeOn(carrier, 0.5);
        goals[load]?.set(x, carrier.y + 0.62, z);
      });
      crates.forEach((joint, id) => {
        const [goal, flight] = [goals[id], flights[id]];
        if (!goal || !flight) return;
        const carrier = cars.find(({ load }) => load === id);
        const isInHands = state.hands.includes(id);
        const isHeld = carrier !== undefined || isInHands;
        const middle = goal.y + crate.height / 2;
        flight.age += seconds;
        const share = flight.age / flightSeconds;
        const turn = carrier ? carrier.heading : Math.PI / 2 + (id % 3) * 0.03;
        joint.scale.copy(size).multiplyScalar(isInHands ? handSize : 1);
        if (!isHeld && share < 1) {
          joint.position.lerpVectors(
            flight.from,
            new Vector3(goal.x, middle, goal.z),
            share,
          );
          joint.position.y += flightHeight * 4 * share * (1 - share);
          joint.rotation.set(0, turn, -share * 2 * Math.PI);
          return;
        }
        if (!isHeld && flight.age < Infinity) {
          flight.age = Infinity;
          dust.burst([goal.x, 0.15, goal.z], 5, [0, 0.7, 0], 1.1);
          splinters.burst([goal.x, 0.5, goal.z], 4, [0, 3, 0], 1.6);
        }
        // Whatever is carried moves along, everything else falls there.
        const pace = isHeld ? 40 : cratePace;
        const step = isPlaced ? 1 - Math.exp(-pace * seconds) : 1;
        joint.position.x += (goal.x - joint.position.x) * step;
        joint.position.z += (goal.z - joint.position.z) * step;
        joint.position.y += (middle - joint.position.y) * step;
        joint.rotation.set(0, turn, 0);
      });
      showLamps(lamps, yard, pawns, state, beat);
      isPlaced = true;
      splinters.advance(seconds);
      dust.advance(seconds);
    },

    direct(figure, position, moment) {
      const { pawns, phase, winners } = moment;
      const { team, role } = findRole(yard.details, position);
      const [car, pawn] = [cars[team], pawns[position]];
      const name = cast[position];
      if (!car || !pawn || !name) return false;
      const isOver = phase === "RANKING";
      const ending = winners.includes(position) ? "CHEER" : "SULK";
      if (role === "CARRIER") {
        followPawn(figure, pawn, turnToCamera);
        const load = yard.readState(pawns).hands[team];
        if (load !== undefined && !isOver) figure.perform("CARRY");
        if (!isOver || pawn.staggerSteps > 0) return true;
        figure.heading = 0;
        figure.speed = 0;
        figure.perform(ending);
        return true;
      }
      sit(figure, name, car, pawns[yard.details.crews[team]?.[0] ?? 0], role);
      if (isOver && role === "LIFTER") figure.perform(ending);
      return true;
    },
  };
}

/** The driver sits, and whoever works the fork stands behind. */
function sit(
  figure: Figure,
  name: FigureName,
  { heading, turn }: Car,
  pawn: Pawn | undefined,
  role: "DRIVER" | "LIFTER",
): void {
  if (!pawn) return;
  const facing = { facingX: Math.sin(heading), facingZ: Math.cos(heading) };
  const { x, z } = placeOn({ ...pawn, ...facing }, seats[role].ahead);
  const isSitting = role === "DRIVER";
  const lift = isSitting ? seatHeightOf(name, minigameScale[name]) : 0;
  figure.position.set(x, seatHeights[role] - lift - (isSitting ? 0 : 0.1), z);
  figure.heading = heading - turnToCamera * Math.sin(heading);
  // Leans into every curve, see `SURF`.
  figure.speed = Math.min(4, Math.abs(turn) * 1.6);
  figure.course = turn > 0 ? -Math.PI / 2 : Math.PI / 2;
  figure.perform(isSitting ? "DRIVE" : "SURF");
}

/** One lamp for every crate, in the color of whoever has it. */
function createLamps(
  pieces: Pieces,
  crateCount: number,
): readonly (readonly Bone[])[] {
  const colors = [carPaints[0].body, "#4aa3c9", "#4a3f4f"];
  return colors.map((color) =>
    Array.from({ length: crateCount }, (_, lamp) => {
      const joint = pieces.add((piece) => {
        const bulb = addPart(piece, createBall(0.23, 16, 10), flat(color));
        bulb.castShadow = false;
      });
      const x = (lamp - (crateCount - 1) / 2) * 0.72;
      joint.position.set(x, scoreY, wallZ + 0.73);
      return joint;
    }),
  );
}

function showLamps(
  lamps: readonly (readonly Bone[])[],
  yard: CrateYard,
  pawns: readonly Pawn[],
  { crates }: ReturnType<CrateYard["readState"]>,
  beat: number,
): void {
  const [first = 0, second = 0] = yard.countCrates(pawns);
  const crateCount = lamps[0]?.length ?? 0;
  const last = crateCount - second;
  const isDraw = first === second;
  const hasLoose = crates.some(({ x }) => yard.findOwner(x) === undefined);
  for (let lamp = 0; lamp < crateCount; lamp++) {
    const color = lamp < first ? 0 : lamp >= last ? 1 : 2;
    lamps.forEach((row, index) => {
      const joint = row[lamp];
      if (!joint) return;
      if (index !== color) return hidePiece(joint);
      const blink = color === 2 && isDraw && hasLoose ? Math.sin(beat * 9) : 0;
      joint.scale.setScalar(1 + 0.12 * blink);
    });
  }
}
