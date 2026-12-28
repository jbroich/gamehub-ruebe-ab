import { describe, expect, test } from "vitest";
import {
  createPawn,
  idle,
  stepsPerSecond,
  type Input,
  type Pawn,
} from "../src/shared/movement.ts";
import { packPawn, unpackPawn } from "../src/shared/messages.ts";
import {
  drive,
  fall,
  packKeys,
  placeOn,
  roundVehicle,
  separateVehicles,
  speedsOf,
  turnBy,
  turnTowards,
  unpackKeys,
  type Handling,
  type Hull,
  type Vehicle,
} from "../src/shared/vehicle.ts";

const cart: Handling = {
  topSpeed: 6,
  reverseSpeed: 2,
  acceleration: 12,
  braking: 18,
  turnSpeed: 3,
  grip: 20,
};
const ball: Hull = { circles: [{ ahead: 0, radius: 0.5 }], weight: 1 };
const long: Hull = {
  circles: [
    { ahead: 0.6, radius: 0.5 },
    { ahead: -0.6, radius: 0.5 },
  ],
  weight: 1,
};

/** Looks to the south, like every new pawn. */
const start = createPawn(0, 0);
const looking = (pawn: Pawn, facingX: number, facingZ: number): Pawn => ({
  ...pawn,
  facingX,
  facingZ,
});

function repeat<Item>(count: number, item: Item, change: (item: Item) => Item) {
  for (; count > 0; count--) item = change(item);
  return item;
}

describe("something that is steered", () => {
  test("gets to its top speed and stops again, forwards and backwards", () => {
    const go = (thrust: number) => (vehicle: Vehicle) =>
      drive(vehicle, { thrust, turn: 0 }, cart);
    const fast = repeat(stepsPerSecond, start as Vehicle, go(1));
    expect(speedsOf(fast).ahead).toBeCloseTo(6);
    expect(fast.z).toBeGreaterThan(4);
    expect(repeat(10, fast, go(0)).velocityZ).toBeCloseTo(0);
    const back = repeat(stepsPerSecond, start as Vehicle, go(-1));
    expect(speedsOf(back).ahead).toBeCloseTo(-2);
  });

  test("turns with the given speed, in both directions", () => {
    const quarter = Math.round((Math.PI / 2 / cart.turnSpeed) * stepsPerSecond);
    for (const turn of [-1, 1]) {
      const turned = repeat(quarter, start as Vehicle, (vehicle) =>
        drive(vehicle, { thrust: 0, turn }, cart),
      );
      expect(turned.facingX).toBeCloseTo(turn, 1);
      expect(Math.hypot(turned.facingX, turned.facingZ)).toBeCloseTo(1);
    }
  });

  test("drifts without grip", () => {
    const driveCurve = (grip: number) => {
      const fast = { ...start, velocityZ: 6 } as Vehicle;
      const turned = repeat(12, fast, (vehicle) =>
        drive(vehicle, { thrust: 1, turn: 1 }, { ...cart, grip }),
      );
      return Math.abs(speedsOf(turned).aside);
    };
    expect(driveCurve(40)).toBeCloseTo(0);
    expect(driveCurve(3)).toBeGreaterThan(3);
  });

  test("turns to a direction and stays there", () => {
    for (const [x, z] of [
      [1, 0],
      [-1, 0],
      [0.6, -0.8],
      [0, -1],
    ] as const) {
      const steer = (vehicle: Vehicle) => {
        const turn = turnTowards(vehicle, x, z, cart);
        return drive(vehicle, { thrust: 0, turn }, cart);
      };
      const turned = repeat(40, start as Vehicle, steer);
      expect(turned.facingX).toBeCloseTo(x);
      expect(turned.facingZ).toBeCloseTo(z);
      const later = repeat(5, turned, steer);
      expect(later.facingX).toBeCloseTo(turned.facingX);
    }
  });

  test("jumps and lands", () => {
    const flying = { ...start, velocityY: 8 };
    const heights: number[] = [];
    repeat(30, flying, (pawn) => {
      heights.push(pawn.y);
      return fall(pawn, 0);
    });
    expect(Math.max(...heights)).toBeGreaterThan(1);
    expect(heights.at(-1)).toBe(0);
  });

  test("knows where its seats are", () => {
    const east = looking(createPawn(3, 1), 1, 0);
    const { x, z } = placeOn(east, 2, 0.5);
    expect([x, z]).toEqual([5, 0.5]);
    expect(placeOn(turnBy(east, 0), 0)).toEqual({ x: 3, z: 1 });
  });
});

describe("whoever gets in the way", () => {
  const crash = (one: Pawn, other: Pawn, hulls = [ball, ball], bounce = 0) => {
    const vehicles = [{ ...one }, { ...other }];
    const crashes = separateVehicles(vehicles, hulls, {}, bounce);
    return { crashes, one: vehicles[0] as Pawn, other: vehicles[1] as Pawn };
  };
  const left = { ...createPawn(0, 0), velocityX: 4 };
  const right = createPawn(0.8, 0);

  test("is pushed along, and the lighter one more", () => {
    const even = crash(left, right);
    expect(even.other.x - even.one.x).toBeCloseTo(1);
    expect(even.one.velocityX).toBeCloseTo(2);
    expect(even.other.velocityX).toBeCloseTo(2);
    expect(even.crashes).toEqual([
      { vehicle: 0, other: 1, speed: 4, x: 1, z: 0 },
    ]);
    const heavy = crash(left, right, [{ ...ball, weight: 9 }, ball]);
    expect(heavy.one.velocityX).toBeCloseTo(3.6);
    expect(heavy.other.x).toBeGreaterThan(even.other.x);
  });

  test("flies off if that is how it is made", () => {
    const { one, other } = crash(left, right, [ball, ball], 1);
    expect(one.velocityX).toBeCloseTo(0);
    expect(other.velocityX).toBeCloseTo(4);
  });

  test("turns if it is hit at its tail", () => {
    const target = looking(createPawn(0, 0), 1, 0);
    const rammer = { ...createPawn(-0.6, -0.8), velocityZ: 5 };
    const { other } = crash(rammer, target, [ball, long]);
    // The tail goes south, so the nose goes north.
    expect(other.facingZ).toBeLessThan(-0.02);
    expect(other.velocityZ).toBeGreaterThan(0);
  });

  test("is left alone from high above", () => {
    const { crashes, one } = crash({ ...left, y: 1 }, right);
    expect(crashes).toEqual([]);
    expect(one).toEqual({ ...left, y: 1 });
  });

  test("obstacles and walls do not give way, but low ones can be jumped", () => {
    const crate = { x: 2, z: 0, halfWidth: 0.5, halfDepth: 0.5, height: 0.6 };
    const bounds = { fromX: -5, toX: 5, fromZ: -1, toZ: 1 };
    const surroundings = { obstacles: [crate], bounds };
    const meet = (pawn: Pawn) => {
      const vehicles = [{ ...pawn }];
      const crashes = separateVehicles(vehicles, [ball], surroundings);
      return { crashes, pawn: vehicles[0] as Pawn };
    };
    const front = meet({ ...createPawn(1.2, 0), velocityX: 5 });
    expect(front.pawn).toMatchObject({ x: 1, velocityX: 0 });
    expect(front.crashes).toEqual([
      { vehicle: 0, obstacle: 0, speed: 5, x: 1, z: 0 },
    ]);
    const above = { ...createPawn(1.2, 0), velocityX: 5, y: 0.6 };
    expect(meet(above).pawn).toEqual(above);
    const wall = meet({ ...createPawn(-3, 0.9), velocityZ: 2 });
    expect(wall.pawn).toMatchObject({ z: 0.5, velocityZ: 0 });
    expect(wall.crashes).toMatchObject([{ vehicle: 0, speed: 2, z: 1 }]);
  });
});

describe("what a pawn on a vehicle carries", () => {
  test("arrives as it was sent, next to everything else", () => {
    const pawn = roundVehicle({
      ...createPawn(1, 2),
      ride: { gauges: [0.12345, -1], marks: [7] },
    });
    expect(pawn.ride?.gauges).toEqual([0.123, -1]);
    const sent = JSON.parse(JSON.stringify(packPawn(pawn))) as ReturnType<
      typeof packPawn
    >;
    expect(unpackPawn(sent)).toEqual(pawn);
    const ducking: Pawn = { ...pawn, isDucking: true };
    expect(unpackPawn(packPawn(ducking))).toEqual(ducking);
    expect(packPawn(createPawn(0, 0))).toHaveLength(10);
  });

  test("keys survive as a single number", () => {
    const numbers = new Set<number>();
    for (const x of [-1, 0, 1]) {
      for (const z of [-1, 0, 1]) {
        for (const jump of [false, true]) {
          for (const shove of [false, true]) {
            const input: Input = { ...idle, x, z, jump, shove };
            expect(unpackKeys(packKeys(input))).toEqual(input);
            numbers.add(packKeys(input));
          }
        }
      }
    }
    expect(numbers.size).toBe(36);
  });
});
