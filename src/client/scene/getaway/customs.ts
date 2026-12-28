import { type Bone, MathUtils } from "three";
import {
  type Barrel,
  type Chaser,
  getaway,
  type Hit,
  type Plan,
} from "../../../shared/minigames/getaway.ts";
import { goods } from "../../../shared/minigames/track.ts";
import { type Drawing, cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, layDown, type Thing } from "../ink/parts.ts";
import { buildBarrel } from "../minigame/goods.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBox,
  createCylinder,
  createPanel,
} from "../shapes/geometries.ts";

/** So many of them are on the road at the same time, at most. */
const most = { CAR: 7, TRUCK: 3 } as const;
const mostBarrels = 8;
/** So long somebody flies who was hit, in steps. */
const flightSteps = 40;

interface Vehicle {
  readonly body: Bone;
  readonly lights: readonly [Bone, Bone];
}

/** Everybody who chases the vans, and what is rolling towards them. */
export class Customs {
  readonly #vehicles: Readonly<Record<Plan["kind"], readonly Vehicle[]>>;
  readonly #barrels: readonly Bone[];
  /** So long ago each of them was last hit, by its number, in seconds. */
  readonly #shaken = new Map<number, { hits: number; age: number }>();

  constructor(pieces: Pieces) {
    const createFleet = (kind: Plan["kind"]) =>
      Array.from({ length: most[kind] }, (): Vehicle => {
        const [body, red, blue] = pieces.addLinked([
          kind === "CAR" ? buildCar : buildTruck,
          (light) => buildLight(light, "#ff4a2a"),
          (light) => buildLight(light, "#3f9bff"),
        ]) as [Bone, Bone, Bone];
        body.add(red, blue);
        const height = kind === "CAR" ? 1.42 : 2.34;
        red.position.set(-0.36, height, kind === "CAR" ? -0.35 : -1.5);
        blue.position.set(0.36, height, kind === "CAR" ? -0.35 : -1.5);
        return { body, lights: [red, blue] };
      });
    this.#vehicles = { CAR: createFleet("CAR"), TRUCK: createFleet("TRUCK") };
    this.#barrels = Array.from({ length: mostBarrels }, () =>
      pieces.add(buildBarrel),
    );
  }

  show(
    chasers: readonly Chaser[],
    hits: readonly Hit[],
    step: number,
    beat: number,
    seconds: number,
  ): void {
    const used = { CAR: 0, TRUCK: 0 };
    const take = (kind: Plan["kind"]) => this.#vehicles[kind][used[kind]++];
    for (const chaser of chasers) {
      const vehicle = take(chaser.kind);
      if (!vehicle) continue;
      const { body, lights } = vehicle;
      const shake = this.#shakeOf(chaser, seconds);
      const { x, z, id, isWarning } = chaser;
      body.scale.setScalar(1);
      body.position.set(x, 0.02 * Math.abs(Math.sin(beat * 23 + id)), z);
      // Whoever is about to jump ducks first.
      const duck = isWarning && z > getaway.chaser.follows - 0.1 ? 0.05 : 0;
      body.rotation.set(
        duck + shake * 0.12,
        shake * 0.3 * Math.sin(beat * 26),
        shake * 0.16 * Math.sin(beat * 31),
      );
      const pace = isWarning ? 22 : 7;
      lights.forEach((light, index) => {
        const isOn = Math.sin(beat * pace + id + index * Math.PI) > 0;
        light.scale.setScalar(isOn ? (isWarning ? 1.7 : 1.15) : 0.7);
      });
    }
    for (const { chaser, step: hitAt, place } of hits) {
      if (chasers.some(({ id }) => id === chaser.id)) continue;
      // Only the last hit sends a truck off the road.
      const isLast = !hits.some(
        (other) => other.chaser.id === chaser.id && other.step > hitAt,
      );
      const age = step - hitAt;
      if (!isLast || age > flightSteps || age < 0) continue;
      const vehicle = take(chaser.kind);
      if (vehicle) fly(vehicle.body, chaser, place, age);
    }
    for (const kind of ["CAR", "TRUCK"] as const) {
      this.#vehicles[kind].forEach(({ body }, index) => {
        if (index >= used[kind]) hidePiece(body);
      });
    }
  }

  /** From 1 right after a barrel that was not enough, to 0. */
  #shakeOf({ id, hits }: Chaser, seconds: number): number {
    const last = this.#shaken.get(id) ?? { hits, age: Infinity };
    const age = hits > last.hits ? 0 : last.age + seconds;
    this.#shaken.set(id, { hits, age });
    return Math.max(0, 1 - age / 0.5);
  }

  showBarrels(barrels: readonly Barrel[]): void {
    const { radius } = getaway.barrel;
    const size = (radius / goods.barrel.halfDepth) * 1.05;
    this.#barrels.forEach((joint, index) => {
      const barrel = barrels[index];
      if (!barrel) return hidePiece(joint);
      const way = barrel.z - getaway.barrel.from;
      // From the hands onto the road, where it bounces once.
      const drop = Math.max(0, 1.25 * (1 - (way / 1.6) ** 2));
      const bounce =
        way > 1.6 && way < 3.2 ? Math.sin(((way - 1.6) / 1.6) * Math.PI) : 0;
      joint.position.set(barrel.x, radius + drop + bounce * 0.22, barrel.z);
      joint.rotation.set(way / radius, 0, 0);
      joint.scale.setScalar(size);
    });
  }
}

/** Over the curb, once around itself and out of the picture. */
function fly(
  body: Bone,
  { id, kind }: Plan,
  { x, z }: { x: number; z: number },
  age: number,
): void {
  const seconds = age / 30;
  const side = x === 0 ? (id % 2 ? 1 : -1) : Math.sign(x);
  const isTruck = kind === "TRUCK";
  const height = isTruck ? 5.5 : 7.5;
  body.position.set(
    x + side * seconds * (isTruck ? 6 : 8),
    Math.max(0, height * seconds - 8 * seconds * seconds),
    z + seconds * 4,
  );
  body.rotation.set(
    seconds * 2.4,
    side * seconds * 5,
    -side * seconds * (isTruck ? 3.5 : 6),
  );
  const left = MathUtils.clamp((flightSteps - age) / 8, 0, 1);
  body.scale.setScalar(left);
}

/** How many points it is worth, large enough to read it while driving. */
function createPlate(points: number): Drawing {
  const size = 256;
  return {
    width: size,
    height: size,
    draw(context) {
      context.fillStyle = palette.ink;
      context.beginPath();
      context.arc(size / 2, size / 2, size / 2 - 4, 0, 2 * Math.PI);
      context.fill();
      context.fillStyle = palette.acid;
      context.beginPath();
      context.arc(size / 2, size / 2, size / 2 - 22, 0, 2 * Math.PI);
      context.fill();
      context.fillStyle = palette.ink;
      context.lineWidth = 34;
      drawDigit(context, points, size);
    },
  };
}

/** Drawn by hand, because scenes have no fonts. */
function drawDigit(
  context: CanvasRenderingContext2D,
  points: number,
  size: number,
): void {
  const at = (x: number, y: number) => [x * size, y * size] as const;
  const lines =
    points === 1
      ? [at(0.38, 0.36), at(0.54, 0.24), at(0.54, 0.78)]
      : [
          at(0.66, 0.25),
          at(0.38, 0.25),
          at(0.36, 0.48),
          at(0.56, 0.46),
          at(0.66, 0.6),
          at(0.56, 0.76),
          at(0.35, 0.74),
        ];
  context.strokeStyle = palette.ink;
  context.lineJoin = "round";
  context.lineCap = "round";
  context.beginPath();
  lines.forEach(([x, y], index) => {
    if (index === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });
  context.stroke();
}

const body = { paint: "#dfe6dc", stripe: "#2f8f6a" } as const;

function addWheels(
  car: Thing,
  x: number,
  places: readonly number[],
  radius: number,
) {
  for (const side of [-1, 1]) {
    for (const z of places) {
      const tire = createCylinder(radius, radius, 0.24, 18);
      const place = [side * x, radius, z] as const;
      addPart(car, tire, cel(palette.rubber), place).rotation.z = Math.PI / 2;
    }
  }
}

/** It looks to the north, so everybody sees its back. */
function buildCar(car: Thing): void {
  const paint = cel(body.paint);
  const glass = cel(palette.navy);
  addPart(car, createBox(1.84, 0.55, 3.8, 0.14), paint, [0, 0.55, 0]);
  addPart(car, createBox(1.9, 0.18, 3.3, 0.04), cel(body.stripe), [0, 0.52, 0]);
  addPart(car, createBox(1.5, 0.52, 1.9, 0.16), paint, [0, 1.05, 0.15]);
  for (const z of [-0.82, 1.12]) {
    addPart(car, createBox(1.32, 0.36, 0.05, 0.02), glass, [0, 1.06, z]);
  }
  for (const side of [-1, 1]) {
    const window = createBox(0.05, 0.34, 1.5, 0.02);
    addPart(car, window, glass, [side * 0.75, 1.06, 0.15]);
    const lamp = createBox(0.34, 0.16, 0.06, 0.02);
    addPart(car, lamp, flat("#ff4a2a"), [side * 0.66, 0.72, 1.9]);
    const beam = createBox(0.36, 0.18, 0.06, 0.02);
    addPart(car, beam, flat(palette.lampCore), [side * 0.62, 0.66, -1.9]);
  }
  addWheels(car, 0.84, [-1.2, 1.2], 0.33);
  const bumper = createBox(1.88, 0.16, 0.12, 0.03);
  addPart(car, bumper, cel(palette.steel), [0, 0.34, 1.92]);
  addPart(
    car,
    createBox(1.1, 0.08, 0.24, 0.02),
    cel(palette.iron),
    [0, 1.35, -0.35],
  );
  const plate = flat("#ffffff", { drawing: createPlate(1) });
  layDown(addDecal(car, createPanel(0.86, 0.86), plate, [0, 1.33, 0.45]));
}

/** They only have two of these, and it shows. */
function buildTruck(truck: Thing): void {
  const paint = cel(body.paint);
  addPart(
    truck,
    createBox(2.3, 0.4, 5.1, 0.08),
    cel(palette.iron),
    [0, 0.6, 0],
  );
  addPart(truck, createBox(2.44, 1.7, 3.3, 0.12), paint, [0, 1.6, 0.85]);
  addPart(
    truck,
    createBox(2.5, 0.3, 3.1, 0.04),
    cel(body.stripe),
    [0, 1.3, 0.85],
  );
  addPart(truck, createBox(2.2, 1.45, 1.5, 0.16), paint, [0, 1.45, -1.7]);
  const glass = createBox(1.9, 0.55, 0.06, 0.02);
  addPart(truck, glass, cel(palette.navy), [0, 1.75, -2.46]);
  for (const side of [-1, 1]) {
    const door = createBox(1.12, 1.4, 0.06, 0.02);
    addPart(truck, door, cel("#c5cfc4"), [side * 0.6, 1.58, 2.52]);
    const lamp = createBox(0.34, 0.2, 0.06, 0.02);
    addPart(truck, lamp, flat("#ff4a2a"), [side * 0.95, 0.68, 2.56]);
    const beam = createBox(0.36, 0.22, 0.06, 0.02);
    addPart(truck, beam, flat(palette.lampCore), [side * 0.8, 0.95, -2.47]);
  }
  addWheels(truck, 1.05, [-1.7, 1, 1.9], 0.42);
  addPart(
    truck,
    createBox(1.2, 0.1, 0.26, 0.02),
    cel(palette.iron),
    [0, 2.24, -1.5],
  );
  const plate = () => flat("#ffffff", { drawing: createPlate(5) });
  layDown(addDecal(truck, createPanel(1.7, 1.7), plate(), [0, 2.47, 0.85]));
  addDecal(truck, createPanel(1.1, 1.1), plate(), [0, 1.62, 2.57]);
}

function buildLight(light: Thing, color: string): void {
  addPart(light, createBox(0.34, 0.22, 0.24, 0.05), flat(color));
}
