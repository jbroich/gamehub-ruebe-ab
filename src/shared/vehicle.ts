// How everything moves that is steered instead of walking: animals, wheels and
// boats. Like `movement.ts`, server and pages run the same code. A pawn that sits
// on something carries what is needed to go on from there, see `Ride`.

import {
  round,
  stepsPerSecond,
  wayFrom,
  type Input,
  type Obstacle,
  type Pawn,
} from "./movement.ts";

/** Where something is and where it goes. Every pawn is one of these. */
export type Vehicle = Pick<
  Pawn,
  | "x"
  | "y"
  | "z"
  | "velocityX"
  | "velocityY"
  | "velocityZ"
  | "facingX"
  | "facingZ"
>;

/** How something can be steered. Meters, seconds and radians. */
export interface Handling {
  readonly topSpeed: number;
  readonly reverseSpeed: number;
  readonly acceleration: number;
  /** Without any thrust, or against the way it moves. */
  readonly braking: number;
  readonly turnSpeed: number;
  /** How quickly it stops sliding sideways. The less, the more it drifts. */
  readonly grip: number;
}

/** Both from -1 to 1. */
export interface Controls {
  readonly thrust: number;
  /** Positive turns the nose from facing south to facing east. */
  readonly turn: number;
}

/** What touches others: circles in a row, from the nose to the tail. */
export interface Hull {
  readonly circles: readonly {
    /** How far in front of the middle. */
    readonly ahead: number;
    readonly radius: number;
  }[];
  /** Compared to the others. The lighter one gives way. */
  readonly weight: number;
}

/** Everything around the vehicles that does not give way. */
export interface Surroundings {
  readonly obstacles?: readonly Obstacle[];
  /** Walls, if there are any. */
  readonly bounds?: {
    readonly fromX: number;
    readonly toX: number;
    readonly fromZ: number;
    readonly toZ: number;
  };
}

/** Two things that got into each other's way during one step. */
export interface Crash {
  readonly vehicle: number;
  /** Missing if it was an obstacle or a wall. */
  readonly other?: number;
  /** Which one of the obstacles. */
  readonly obstacle?: number;
  /** How fast both came closer, in meters per second. */
  readonly speed: number;
  /** The direction from the vehicle to what it hit. */
  readonly x: number;
  readonly z: number;
}

export const gravity = 26;
/** Whoever is this much higher jumps over the other one. */
const clearance = 0.7;
/** Each pass halves what is left of an overlap that others caused. */
const passes = 4;

/** Turns the nose. The angle has to be small, as in a single step. */
export function turnBy<Kind extends Vehicle>(
  vehicle: Kind,
  angle: number,
): Kind {
  // Sine and cosine may differ in the last digit between browsers.
  const x = vehicle.facingX + vehicle.facingZ * angle;
  const z = vehicle.facingZ - vehicle.facingX * angle;
  const length = Math.sqrt(x * x + z * z);
  return { ...vehicle, facingX: x / length, facingZ: z / length };
}

/** How fast it moves towards its nose, and how fast to the side. */
export function speedsOf(vehicle: Vehicle): { ahead: number; aside: number } {
  const { velocityX, velocityZ, facingX, facingZ } = vehicle;
  return {
    ahead: velocityX * facingX + velocityZ * facingZ,
    aside: velocityX * facingZ - velocityZ * facingX,
  };
}

/** Steers and moves by one step, along the ground. */
export function drive<Kind extends Vehicle>(
  vehicle: Kind,
  { thrust, turn }: Controls,
  handling: Handling,
): Kind {
  const turned = turnBy(vehicle, (turn * handling.turnSpeed) / stepsPerSecond);
  const { ahead, aside } = speedsOf(turned);
  const { topSpeed, reverseSpeed, acceleration, braking, grip } = handling;
  const goal = thrust * (thrust > 0 ? topSpeed : reverseSpeed);
  const isSpeedingUp = goal * ahead >= 0 && Math.abs(goal) > Math.abs(ahead);
  const change = (isSpeedingUp ? acceleration : braking) / stepsPerSecond;
  const speed = approach(ahead, goal, change);
  const drift = approach(aside, 0, grip / stepsPerSecond);
  const velocityX = turned.facingX * speed + turned.facingZ * drift;
  const velocityZ = turned.facingZ * speed - turned.facingX * drift;
  return {
    ...turned,
    velocityX,
    velocityZ,
    x: turned.x + velocityX / stepsPerSecond,
    z: turned.z + velocityZ / stepsPerSecond,
  };
}

/**
 * How to turn so that the nose points into a direction, which has to have a
 * length of 1. Goes the shorter way around and stops exactly there.
 */
export function turnTowards(
  { facingX, facingZ }: Vehicle,
  x: number,
  z: number,
  { turnSpeed }: Pick<Handling, "turnSpeed">,
): number {
  const side = x * facingZ - z * facingX;
  if (x * facingX + z * facingZ < 0) return side < 0 ? -1 : 1;
  const turn = (side * stepsPerSecond) / turnSpeed;
  return Math.min(1, Math.max(-1, turn));
}

/** Falls by one step and lands on the ground, whose height is given. */
export function fall<Kind extends Vehicle>(
  vehicle: Kind,
  ground: number,
): Kind {
  const velocityY = vehicle.velocityY - gravity / stepsPerSecond;
  const y = vehicle.y + velocityY / stepsPerSecond;
  return y <= ground
    ? { ...vehicle, y: ground, velocityY: 0 }
    : { ...vehicle, y, velocityY };
}

/** Where something is that is fixed to a vehicle, in front of it and beside. */
export function placeOn(
  { x, z, facingX, facingZ }: Vehicle,
  ahead: number,
  aside = 0,
): { x: number; z: number } {
  return {
    x: x + facingX * ahead + facingZ * aside,
    z: z + facingZ * ahead - facingX * aside,
  };
}

/** Moves a value towards a goal, but never beyond. */
export function approach(value: number, goal: number, change: number): number {
  return value < goal
    ? Math.min(goal, value + change)
    : Math.max(goal, value - change);
}

/**
 * Keeps vehicles out of each other and of everything around them. Changes them
 * in place, because every one of them may push all others.
 * @param hulls In the order of the vehicles. Without one, it touches nobody.
 * @param bounce From 0, both go on together, to 1, they fly apart.
 * @returns who hit what, at most once for every two of them.
 */
export function separateVehicles(
  vehicles: Vehicle[],
  hulls: readonly (Hull | undefined)[],
  { obstacles = [], bounds }: Surroundings,
  bounce = 0,
): Crash[] {
  const crashes = new Map<string, Crash>();
  const report = (key: string, crash: Crash) => {
    if (crash.speed <= 0 || crashes.has(key)) return;
    crashes.set(key, crash);
  };
  for (let pass = 0; pass < passes; pass++) {
    vehicles.forEach((vehicle, index) => {
      const hull = hulls[index];
      if (!hull) return;
      for (let other = index + 1; other < vehicles.length; other++) {
        const [target, targetHull] = [vehicles[other], hulls[other]];
        if (!target || !targetHull) continue;
        const crash = pushApart(vehicle, hull, target, targetHull, bounce);
        if (crash) {
          report(`${index} ${other}`, { ...crash, vehicle: index, other });
        }
      }
      obstacles.forEach((obstacle, number) => {
        if (vehicle.y >= obstacle.height) return;
        const crash = pushOut(vehicle, hull, bounce, (x, z) =>
          wayFrom(obstacle, x, z),
        );
        if (crash) {
          const key = `${index} obstacle ${number}`;
          report(key, { ...crash, vehicle: index, obstacle: number });
        }
      });
      if (!bounds) return;
      const { fromX, toX, fromZ, toZ } = bounds;
      const walls = [
        (x: number) => ({ x: 1, z: 0, distance: x - fromX }),
        (x: number) => ({ x: -1, z: 0, distance: toX - x }),
        (_: number, z: number) => ({ x: 0, z: 1, distance: z - fromZ }),
        (_: number, z: number) => ({ x: 0, z: -1, distance: toZ - z }),
      ];
      walls.forEach((findWay, side) => {
        const crash = pushOut(vehicle, hull, bounce, findWay);
        if (crash) {
          report(`${index} wall ${side}`, { ...crash, vehicle: index });
        }
      });
    });
  }
  return [...crashes.values()];
}

/** The way from something that stands still to a place. */
type FindWay = (
  x: number,
  z: number,
) => { x: number; z: number; distance: number };

type Contact = Pick<Crash, "speed" | "x" | "z">;

function pushOut(
  vehicle: Vehicle,
  hull: Hull,
  bounce: number,
  findWay: FindWay,
): Contact | undefined {
  let contact: Contact | undefined;
  for (const { ahead, radius } of hull.circles) {
    const place = placeOn(vehicle, ahead);
    const { x, z, distance } = findWay(place.x, place.z);
    const overlap = radius - distance;
    if (overlap <= 0) continue;
    shift(vehicle, hull, ahead, x * overlap, z * overlap);
    const speed = -(vehicle.velocityX * x + vehicle.velocityZ * z);
    if (speed > 0) {
      vehicle.velocityX += x * speed * (1 + bounce);
      vehicle.velocityZ += z * speed * (1 + bounce);
    }
    if (speed > (contact?.speed ?? -Infinity)) {
      // Adding zero turns -0 into 0.
      contact = { speed, x: 0 - x, z: 0 - z };
    }
  }
  return contact;
}

function pushApart(
  one: Vehicle,
  oneHull: Hull,
  other: Vehicle,
  otherHull: Hull,
  bounce: number,
): Contact | undefined {
  if (Math.abs(one.y - other.y) > clearance) return undefined;
  const share = otherHull.weight / (oneHull.weight + otherHull.weight);
  let contact: Contact | undefined;
  for (const front of oneHull.circles) {
    for (const back of otherHull.circles) {
      const from = placeOn(one, front.ahead);
      const to = placeOn(other, back.ahead);
      let [x, z] = [to.x - from.x, to.z - from.z];
      const distance = Math.sqrt(x * x + z * z);
      const overlap = front.radius + back.radius - distance;
      if (overlap <= 0) continue;
      // Exactly in the same place, any direction is right.
      [x, z] = distance > 0 ? [x / distance, z / distance] : [0, 1];
      const push = -overlap * share;
      shift(one, oneHull, front.ahead, x * push, z * push);
      const rest = overlap * (1 - share);
      shift(other, otherHull, back.ahead, x * rest, z * rest);
      const speed =
        (one.velocityX - other.velocityX) * x +
        (one.velocityZ - other.velocityZ) * z;
      if (speed > 0) {
        const change = speed * (1 + bounce);
        one.velocityX -= x * change * share;
        one.velocityZ -= z * change * share;
        other.velocityX += x * change * (1 - share);
        other.velocityZ += z * change * (1 - share);
      }
      if (speed > (contact?.speed ?? -Infinity)) contact = { speed, x, z };
    }
  }
  return contact;
}

/** Moves a vehicle. Whatever is pushed at its nose or its tail also turns. */
function shift(
  vehicle: Vehicle,
  { circles }: Hull,
  ahead: number,
  x: number,
  z: number,
): void {
  vehicle.x += x;
  vehicle.z += z;
  if (ahead === 0) return;
  const reach = circles.reduce(
    (longest, circle) =>
      Math.max(longest, circle.ahead * circle.ahead + circle.radius ** 2),
    0,
  );
  const aside = x * vehicle.facingZ - z * vehicle.facingX;
  const { facingX, facingZ } = turnBy(
    vehicle,
    (aside * ahead) / (ahead * ahead + reach),
  );
  vehicle.facingX = facingX;
  vehicle.facingZ = facingZ;
}

/** Every step ends with rounded numbers, like in `movement.ts`. */
export function roundVehicle(pawn: Pawn): Pawn {
  const { ride } = pawn;
  return {
    ...pawn,
    x: round(pawn.x),
    y: round(pawn.y),
    z: round(pawn.z),
    velocityX: round(pawn.velocityX),
    velocityY: round(pawn.velocityY),
    velocityZ: round(pawn.velocityZ),
    facingX: round(pawn.facingX),
    facingZ: round(pawn.facingZ),
    ...(ride && {
      ride: { gauges: ride.gauges.map(round), marks: ride.marks },
    }),
  };
}

/** Which keys are down, as a single number for the marks of a `Ride`. */
export function packKeys({ x, z, jump, shove }: Input): number {
  return (
    Math.sign(x) +
    1 +
    3 * (Math.sign(z) + 1) +
    (jump ? 9 : 0) +
    (shove ? 18 : 0)
  );
}

/**
 * The keys again. That is also the best guess what a player does next, whose
 * inputs are still underway: whoever steers something holds the same keys for
 * many steps.
 */
export function unpackKeys(keys: number): Input {
  return {
    x: (keys % 3) - 1,
    z: (Math.floor(keys / 3) % 3) - 1,
    jump: Math.floor(keys / 9) % 2 === 1,
    shove: Math.floor(keys / 18) % 2 === 1,
  };
}
