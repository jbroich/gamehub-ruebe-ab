import { type Bone, Group, MathUtils, Vector3 } from "three";
import {
  type CrateYard,
  findOwner,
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
import { buildCrate } from "../minigame/goods.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import type {
  BuildScenery,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { hidePiece, Pieces } from "../minigame/pieces.ts";
import { minigameScale } from "../minigame/sizes.ts";
import { createBall } from "../shapes/geometries.ts";
import { buildLoadingYard, scoreY, wallZ } from "./loading-yard.ts";
import { carPaints, Forklift, seatHeights } from "./truck.ts";

export const fieldOfView = 33;

/** The whole yard. It leans a bit to where the own forklift is. */
export function createGameShot(x: number): Shot {
  return {
    position: [x * 0.3, 10.6, 15.6],
    target: [x * 0.26, 0.35, -0.75],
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
  buildLoadingYard(place);
  const surroundings = materials.createGroup(baker.bake(place));

  const pieces = new Pieces();
  const cars: Car[] = carPaints.map((paint, team) => ({
    model: new Forklift(pieces, paint),
    way: 0,
    heading: team === 0 ? Math.PI / 2 : -Math.PI / 2,
    turn: 0,
    load: undefined,
  }));
  const crates = Array.from({ length: forklift.crateCount }, () =>
    pieces.add(buildCrate),
  );
  const lamps = createLamps(pieces);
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
    framing: { center: new Vector3(0, 0.5, 0), extent: 14.5, lineScale: 0.95 },
    // Whoever sits on a forklift is easy to find.
    markerSize: 1.15,
    // Below a forklift, only half of a ring would be visible.
    hasOwnTeamRings: (position) =>
      findRole(yard.details, position).role !== "GUARD",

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
      return { ...createGameShot(x), pace: 2.4 };
    },

    advance({ pawns, phase }, seconds) {
      beat += seconds;
      const state = yard.readState(pawns);
      state.crates.forEach(({ id, x, z, level }) => {
        goals[id]?.set(x, level * crate.height, z);
      });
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
          const { x, z } = placeOn(
            {
              ...pawn,
              facingX: Math.sin(car.heading),
              facingZ: Math.cos(car.heading),
            },
            forklift.fork.ahead,
          );
          goals[load]?.set(x, fork.height + 0.05, z);
        } else if (car.load !== undefined && phase === "PLAYING") {
          const goal = goals[car.load];
          const isHard = (crates[car.load]?.position.y ?? 0) > 0.75;
          if (goal && isHard) {
            splinters.burst([goal.x, 0.5, goal.z], 7, [0, 4, 0], 2);
            camera.shake(0.05);
          }
        }
        car.load = load;
      });
      crates.forEach((joint, id) => {
        const goal = goals[id];
        if (!goal) return;
        const carrier = cars.find(({ load }) => load === id);
        // Whatever hangs on a fork moves with it, everything else falls there.
        const pace = !isPlaced ? Infinity : carrier ? 40 : cratePace;
        const share = pace === Infinity ? 1 : 1 - Math.exp(-pace * seconds);
        const middle = goal.y + crate.height / 2;
        joint.position.x += (goal.x - joint.position.x) * share;
        joint.position.z += (goal.z - joint.position.z) * share;
        joint.position.y += (middle - joint.position.y) * share;
        joint.scale.copy(size);
        const turn = carrier ? carrier.heading : Math.PI / 2 + (id % 3) * 0.03;
        joint.rotation.y = turn;
        const drop = MathUtils.clamp(joint.position.y - middle, 0, 1);
        joint.rotation.x = drop * 0.35;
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
      if (role === "GUARD") {
        followPawn(figure, pawn, turnToCamera);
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
function createLamps(pieces: Pieces): readonly (readonly Bone[])[] {
  const colors = [carPaints[0].body, "#4aa3c9", "#4a3f4f"];
  return colors.map((color) =>
    Array.from({ length: forklift.crateCount }, (_, lamp) => {
      const joint = pieces.add((piece) => {
        const bulb = addPart(piece, createBall(0.23, 16, 10), flat(color));
        bulb.castShadow = false;
      });
      const x = (lamp - (forklift.crateCount - 1) / 2) * 0.72;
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
  const last = forklift.crateCount - second;
  const isDraw = first === second;
  const hasLoose = crates.some(({ x }) => findOwner(x) === undefined);
  for (let lamp = 0; lamp < forklift.crateCount; lamp++) {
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
