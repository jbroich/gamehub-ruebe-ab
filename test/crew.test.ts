import { describe, expect, test } from "vitest";
import { Glide } from "../src/client/glide.ts";
import type { GuessInput } from "../src/client/prediction.ts";
import {
  createPawn,
  idle,
  type Input,
  type MovePawns,
  type Pawn,
} from "../src/shared/movement.ts";
import {
  approach,
  drive,
  packKeys,
  placeOn,
  roundVehicle,
  unpackKeys,
  type Handling,
} from "../src/shared/vehicle.ts";
import {
  badConnection,
  createRandom,
  World,
  type Conditions,
  type WorldOptions,
} from "./network.ts";

const cart: Handling = {
  topSpeed: 6,
  reverseSpeed: 3,
  acceleration: 10,
  braking: 14,
  turnSpeed: 2.4,
  grip: 24,
};
/** How quickly the lever follows its key, per second. */
const leverSpeed = 1.5;
const secondSeat = -0.8;

/**
 * One cart for two, made up for these tests: the first one only steers, and the
 * second one only decides how fast it goes and holds a lever.
 */
const moveCart: MovePawns = (pawns, inputs) => {
  const [first, second] = pawns as [Pawn, Pawn];
  const [steering = idle, pushing = idle] = inputs;
  const cartNow = drive(
    first,
    { turn: Math.sign(steering.x), thrust: Math.sign(pushing.z) },
    cart,
  );
  const [lever = 0] = second.ride?.gauges ?? [];
  const seat = placeOn(cartNow, secondSeat);
  const goal = pushing.jump ? 1 : 0;
  return [
    { ...cartNow, ride: { gauges: [], marks: [packKeys(steering)] } },
    {
      ...cartNow,
      ...seat,
      ride: {
        gauges: [approach(lever, goal, leverSpeed / 30)],
        marks: [packKeys(pushing)],
      },
    },
  ].map(roundVehicle);
};

const guessHeldKeys: GuessInput = ({ ride }) => unpackKeys(ride?.marks[0] ?? 4);

/** Both change their mind all the time, but never at the same moment. */
function createCrew(seed: number): (player: number, now: number) => Input {
  const random = createRandom(seed);
  const minds = new Map<number, { until: number; input: Input }>();
  return (player, now) => {
    const mind = minds.get(player);
    if (mind && now < mind.until) return mind.input;
    const input: Input = {
      x: Math.floor(random() * 3) - 1,
      z: random() < 0.8 ? 1 : -1,
      jump: random() < 0.5,
      shove: false,
    };
    minds.set(player, { until: now + 300 + random() * 900, input });
    return input;
  };
}

function openWorld(changes: Partial<WorldOptions> = {}) {
  const seed = changes.seed ?? 1;
  const ride = { gauges: [], marks: [4] };
  const world = new World({
    starts: [
      { ...createPawn(0, 0), ride },
      { ...createPawn(0, secondSeat), ride: { gauges: [0], marks: [4] } },
    ],
    arena: { server: moveCart, page: () => moveCart },
    conditions: badConnection,
    guessInput: guessHeldKeys,
    seed,
    readInput: createCrew(seed),
    ...changes,
  });
  world.run(3000);
  return world;
}

/** The largest changes from one frame to the next that a page shows. */
function watch(world: World, ms: number) {
  const largest = { way: 0, jolt: 0, turn: 0, lever: 0, tear: 0 };
  const keep = (name: keyof typeof largest, value: number) => {
    largest[name] = Math.max(largest[name], value);
  };
  const before = world.pages.map(() => undefined as Pawn[] | undefined);
  const speeds = world.pages.map(
    () => undefined as [number, number] | undefined,
  );
  world.onFrame = (player) => {
    const shown = world.shownBy(player);
    const [first, second] = shown as [Pawn, Pawn];
    const [firstBefore, secondBefore] = before[player] ?? [];
    before[player] = shown;
    // The seat belongs to the cart, no matter who looks at it.
    const seat = placeOn(first, secondSeat);
    keep("tear", Math.hypot(second.x - seat.x, second.z - seat.z));
    if (!firstBefore || !secondBefore) return;
    const [x, z] = [first.x - firstBefore.x, first.z - firstBefore.z];
    keep("way", Math.hypot(x, z));
    const speed = speeds[player];
    if (speed) keep("jolt", Math.hypot(x - speed[0], z - speed[1]));
    speeds[player] = [x, z];
    const cosine =
      first.facingX * firstBefore.facingX + first.facingZ * firstBefore.facingZ;
    keep("turn", Math.acos(Math.min(1, cosine)));
    const [lever = 0] = second.ride?.gauges ?? [];
    const [leverBefore = 0] = secondBefore.ride?.gauges ?? [];
    keep("lever", Math.abs(lever - leverBefore));
  };
  world.run(ms);
  return largest;
}

const goodConnection: Conditions = {
  delayMs: 30,
  jitterMs: 10,
  slowShare: 0,
  slowMs: 0,
};
/** How far it gets per frame, and how far it turns, if it moves by itself. */
const usual = { way: cart.topSpeed / 60, turn: cart.turnSpeed / 60 };

describe("two who steer the same thing", () => {
  test("see it move like any other cart over the internet", () => {
    const seen = watch(openWorld({ conditions: goodConnection }), 60_000);
    expect(seen.way).toBeLessThan(usual.way * 1.3);
    // Its speed never changes from one frame to the next, only bit by bit.
    expect(seen.jolt).toBeLessThan(usual.way * 0.3);
    expect(seen.turn).toBeLessThan(usual.turn * 2);
    expect(seen.lever).toBeLessThan((leverSpeed / 60) * 2);
  });

  test("never see it jump, even with 100 ms delay and late messages", () => {
    // What the other one did is known up to 0.7 s later. In this time, the cart
    // could be three meters away from the guess.
    const seen = watch(openWorld(), 60_000);
    expect(seen.way).toBeLessThan(usual.way * 2.5);
    expect(seen.jolt).toBeLessThan(usual.way * 0.6);
    expect(seen.turn).toBeLessThan(usual.turn * 4);
    expect(seen.lever).toBeLessThan((leverSpeed / 60) * 2.5);
  });

  test("would see it in two places if it was shown as while walking", () => {
    const seen = watch(openWorld({ guessInput: undefined }), 20_000);
    expect(seen.tear).toBeGreaterThan(1.5);
  });

  test("end up with what the server says", () => {
    const world = openWorld({ seed: 2 });
    world.run(5000);
    world.readInput = () => idle;
    world.run(3000);
    for (const player of world.pages.keys()) {
      expect(world.shownBy(player)).toEqual(world.room.pawns);
    }
  });

  test("each of them feels the own half at once", () => {
    const world = openWorld({ seed: 3 });
    world.readInput = () => idle;
    world.run(3000);
    const [before] = world.shownBy(0) as [Pawn];
    world.readInput = (player) => (player === 0 ? { ...idle, x: 1 } : idle);
    world.run(120);
    const [after] = world.shownBy(0) as [Pawn];
    expect(after.facingX).not.toBeCloseTo(before.facingX, 1);
  });
});

describe("a correction", () => {
  test("changes neither the place nor the speed at first", () => {
    const glide = new Glide();
    glide.start([0.5], [2]);
    glide.settle(0.001);
    expect(glide.offset[0]).toBeCloseTo(0.502, 3);
    for (let count = 0; count < 100; count++) glide.settle(0.01);
    expect(Math.abs(glide.offset[0] ?? 0)).toBeLessThan(0.02);
    glide.settle(3);
    expect(glide.offset).toEqual([]);
  });

  test("does not depend on the number of frames", () => {
    const [few, many] = [new Glide(), new Glide()];
    few.start([1], [-3]);
    many.start([1], [-3]);
    few.settle(0.2);
    for (let count = 0; count < 20; count++) many.settle(0.01);
    expect(few.offset[0]).toBeCloseTo(many.offset[0] ?? 0, 3);
  });

  test("lets go at once of whoever was put somewhere else", () => {
    const glide = new Glide();
    glide.start([0, 0, 40], [0, 0, 0]);
    expect(glide.offset).toEqual([]);
  });
});
