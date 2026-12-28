// Schmugglerboot: two teams row along the canal at night. In every boat, one
// rows on the left and one on the right, so they need a common rhythm. With
// three, the last one steers.

import {
  createPawn,
  round,
  stepsPerSecond,
  type Input,
  type MovePawns,
  type Obstacle,
  type Pawn,
} from "../movement.ts";
import { createRandom, drawInteger, type Random } from "../random.ts";
import {
  approach,
  packKeys,
  placeOn,
  roundVehicle,
  separateVehicles,
  speedsOf,
  turnBy,
  unpackKeys,
  type Hull,
} from "../vehicle.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";

/** Every number of the rules. Meters, seconds and radians, times in steps. */
export const smugglerBoat = {
  /** From the start to the hiding place. Both row to the east. */
  length: 128,
  halfDepth: 5.4,
  oar: {
    /**
     * An oar goes from -1, far in front, to 1, far behind. In the water it takes
     * a bit longer than on the way back.
     */
    pull: 3.5,
    recover: 4.6,
    /** Where on its way an oar has the most strength. */
    best: 0.3,
    /** What a single oar adds to the speed there. */
    thrust: 3.7,
    /** The same for how fast the boat turns. */
    twist: 3.1,
    /** Both at the same time are much more than twice as good. */
    unison: 0.7,
    /** No further apart than this, both count as together. */
    togetherness: 0.35,
    /** An oar that stays in the water behind brakes, and turns the boat. */
    brake: 0.9,
    brakeTwist: 0.42,
  },
  /** With three in it, a boat is heavier. */
  load: 0.8,
  /** The share of speed that the water takes away, per second. */
  drag: 0.62,
  sideDrag: 3.2,
  spinDrag: 3.4,
  /** The current turns every boat a bit along the canal. */
  alignment: 1.7,
  rudder: 3.9,
  highestSpin: 1.3,
  /** Whoever hits something faster than this drops the oars. */
  crashSpeed: 1.5,
  crashSteps: 42,
  /**
   * Right behind another boat, the water comes along. That is to be seen, and
   * whoever is ahead can steer away and take it with them.
   */
  wake: { to: 9, halfWidth: 1.5, speed: 1.5 },
  /**
   * A gate closes the canal before the last sprint. Whoever is there first has
   * to push it open, and that gives the others some time.
   */
  lock: { x: 97, halfWidth: 0.25, reach: 0.5, openSteps: 56 },
  barge: { halfWidth: 3.6, halfDepth: 1.25, speed: 1.15 },
  /**
   * A buoy costs a boat most of its speed and then gives way. For so many steps,
   * no other one is in its way.
   */
  buoy: { half: 0.34, speedLeft: 0.25, crashSteps: 18, giveWaySteps: 70 },
  /** In meters per second, a boat slides off whatever it ran into. */
  sliding: 1.7,
  /** After the first boat arrived, everybody has seen who won. */
  runOut: stepsPerSecond,
  /** Nobody needs that long who rows at all. */
  longest: 52 * stepsPerSecond,
} as const;

const hull: Hull = {
  circles: [
    { ahead: 1.25, radius: 0.5 },
    { ahead: 0.35, radius: 0.72 },
    { ahead: -0.55, radius: 0.72 },
    { ahead: -1.35, radius: 0.5 },
  ],
  weight: 1,
};
/** From the middle of a boat to its bow. */
export const bowLength = 1.75;

/** As long as the lock is closed, nobody gets past. */
const gate: Obstacle = {
  x: smugglerBoat.lock.x,
  z: 0,
  halfWidth: smugglerBoat.lock.halfWidth,
  halfDepth: smugglerBoat.halfDepth + 1,
  height: 2,
};

export type Bench = "LEFT" | "RIGHT" | "STERN";
const benches: readonly Bench[] = ["LEFT", "RIGHT", "STERN"];
/** Where everybody sits, compared to the middle of the boat. */
export const benchPlaces: Readonly<Record<Bench, number>> = {
  LEFT: 0.55,
  RIGHT: -0.3,
  STERN: -1.15,
};

export interface SmugglerBoatDetails {
  readonly seed: number;
  /** Who sits where in both boats, by position and in the order of `Bench`. */
  readonly crews: readonly (readonly number[])[];
}

/** Something in the canal. */
export interface Hazard extends Obstacle {
  readonly id: number;
  readonly kind: "BARGE" | "BUOY";
}

interface Plan {
  readonly id: number;
  readonly kind: Hazard["kind"];
  readonly x: number;
  readonly z: number;
}

/** What everybody can see of a boat. */
export interface BoatState {
  /** For how many more steps no buoy is in its way, because one just was. */
  readonly rest: number;
  /** Left and right, see `smugglerBoat.oar`. */
  readonly oars: readonly [left: number, right: number];
  /** Whether they are in the water. */
  readonly pulls: readonly [left: boolean, right: boolean];
  /** How fast it turns. */
  readonly spin: number;
  /** For how many more steps nobody has an oar in their hands. */
  readonly daze: number;
}

export function findBench(
  { crews }: SmugglerBoatDetails,
  position: number,
): { team: number; bench: Bench } {
  const team = crews.findIndex((crew) => crew.includes(position));
  const bench = benches[crews[team]?.indexOf(position) ?? -1];
  if (!bench) throw new RangeError(`Nobody has the position ${position}`);
  return { team, bench };
}

/** The canal with everything in it. Everything follows from the pawns. */
export class Canal {
  readonly details: SmugglerBoatDetails;
  readonly #plans: readonly Plan[];

  constructor(details: SmugglerBoatDetails) {
    this.details = details;
    this.#plans = fillCanal(createRandom(details.seed));
  }

  /** Barges come towards the boats, everything else stays where it is. */
  hazardsAt(step: number): Hazard[] {
    const { barge, buoy } = smugglerBoat;
    const moved = (barge.speed * step) / stepsPerSecond;
    return this.#plans.map(({ id, kind, x, z }) => {
      if (kind === "BUOY") {
        const { half } = buoy;
        return { id, kind, x, z, halfWidth: half, halfDepth: half, height: 1 };
      }
      const { halfWidth, halfDepth } = barge;
      const place = { x: round(x - moved), z };
      return { id, kind, ...place, halfWidth, halfDepth, height: 1 };
    });
  }

  /** How far the gate of the lock is open, from 0 to 1. */
  readLock(pawns: readonly Pawn[]): number {
    const [lead = -1] = this.details.crews[0] ?? [];
    const opened = pawns[lead]?.ride?.marks[2] ?? 0;
    return opened / smugglerBoat.lock.openSteps;
  }

  readBoat(pawns: readonly Pawn[], team: number): BoatState {
    const [left = -1, right = -1] = this.details.crews[team] ?? [];
    const daze = pawns[left]?.staggerSteps ?? 0;
    const read = (position: number) => {
      const { ride } = pawns[position] ?? {};
      const [oar = -1, spin = 0] = ride?.gauges ?? [];
      const { jump } = unpackKeys(ride?.marks[0] ?? packKeys(noKeys));
      return { oar, spin, isPulling: jump && daze === 0 };
    };
    const [first, second] = [read(left), read(right)];
    return {
      oars: [first.oar, second.oar],
      pulls: [first.isPulling, second.isPulling],
      spin: first.spin,
      daze,
      rest: pawns[left]?.ride?.marks[1] ?? 0,
    };
  }

  readonly move: MovePawns = (pawns, inputs, step) => {
    const { crews } = this.details;
    const { length, halfDepth, crashSpeed, crashSteps } = smugglerBoat;
    const keysOf = (position: number) =>
      inputs[position] ??
      unpackKeys(pawns[position]?.ride?.marks[0] ?? packKeys(noKeys));
    const before = crews.map(([left = 0]) => pawns[left] as Pawn);
    const states = crews.map(([left = 0, right = 0, stern], team) =>
      row(before[team] as Pawn, {
        ...this.readBoat(pawns, team),
        keys: [keysOf(left), keysOf(right)],
        helm: stern === undefined ? 0 : Math.sign(keysOf(stern).z),
        load: stern === undefined ? 1 : smugglerBoat.load,
        isInWake: isBehind(before[team], before[1 - team]),
      }),
    );

    const boats = states.map(({ boat }) => boat);
    const hazards = this.hazardsAt(step).filter(({ x }) =>
      boats.some((boat) => Math.abs(boat.x - x) < 8),
    );
    const barges = hazards.filter(({ kind }) => kind === "BARGE");
    const buoys = hazards.filter(({ kind }) => kind === "BUOY");
    const bounds = {
      fromX: -4,
      toX: length + 12,
      fromZ: -halfDepth,
      toZ: halfDepth,
    };
    const { lock } = smugglerBoat;
    const [lead = 0] = crews[0] ?? [];
    let opened = pawns[lead]?.ride?.marks[2] ?? 0;
    const isPushed = boats.some(
      ({ x }) => x + bowLength > lock.x - lock.halfWidth - lock.reach,
    );
    if (opened > 0 || isPushed) opened = Math.min(lock.openSteps, opened + 1);
    const gates = opened < lock.openSteps ? [gate] : [];
    const crashes = separateVehicles(
      boats,
      boats.map(() => hull),
      { obstacles: [...barges, ...gates], bounds },
      0.35,
    );
    boats.forEach((boat, team) => {
      slideOff(boat, barges, (states[team]?.daze ?? 0) > 0);
    });
    const dazes = states.map(({ daze }) => daze);
    const buoyRests = before.map(({ ride }, team) => {
      const rest = Math.max(0, (ride?.marks[1] ?? 0) - 1);
      const boat = boats[team];
      if (rest > 0 || !boat || !buoys.some((buoy) => isTouching(boat, buoy))) {
        return rest;
      }
      const { buoy } = smugglerBoat;
      boat.velocityX *= buoy.speedLeft;
      boat.velocityZ *= buoy.speedLeft;
      dazes[team] = Math.max(dazes[team] ?? 0, buoy.crashSteps);
      return buoy.giveWaySteps;
    });
    for (const { vehicle, obstacle, speed } of crashes) {
      // The other boat, the walls and the gate only cost speed.
      const isBarge = obstacle !== undefined && obstacle < barges.length;
      if (!isBarge || speed < crashSpeed) continue;
      if (dazes[vehicle] === 0) dazes[vehicle] = crashSteps;
    }

    const moved = [...pawns];
    crews.forEach((crew, team) => {
      const [boat, state] = [boats[team], states[team]];
      if (!boat || !state) return;
      crew.forEach((position, index) => {
        const bench = benches[index] ?? "STERN";
        // The first one also carries what belongs to the whole boat.
        const isFirst = index === 0;
        const gauges =
          bench === "STERN"
            ? [state.helm]
            : [state.oars[index] ?? -1, ...(isFirst ? [state.spin] : [])];
        moved[position] = {
          ...boat,
          ...(isFirst ? {} : placeOn(boat, benchPlaces[bench])),
          staggerSteps: dazes[team] ?? 0,
          ride: {
            gauges,
            marks: [
              packKeys(keysOf(position)),
              ...(isFirst ? [buoyRests[team] ?? 0] : []),
              ...(position === lead ? [opened] : []),
            ],
          },
        };
      });
    });
    return moved.map(roundVehicle);
  };

  /** Whether the bow has reached the hiding place. */
  hasArrived(pawns: readonly Pawn[], team: number): boolean {
    const boat = pawns[this.details.crews[team]?.[0] ?? -1];
    return boat !== undefined && boat.x + bowLength >= smugglerBoat.length;
  }
}

function isTouching(boat: Pawn, { x, z, halfWidth }: Hazard): boolean {
  return hull.circles.some(({ ahead, radius }) => {
    const place = placeOn(boat, ahead);
    const [toX, toZ] = [x - place.x, z - place.z];
    const reach = radius + halfWidth;
    return toX * toX + toZ * toZ < reach * reach;
  });
}

/**
 * Whoever has something right in front of the bow gets around it bit by bit. A
 * crew that looks for its oars drifts aside, so nobody hits the same barge again
 * and again.
 */
function slideOff(
  boat: Pawn,
  hazards: readonly Hazard[],
  isDazed: boolean,
): void {
  const bow = placeOn(boat, bowLength);
  for (const { x, z, halfWidth, halfDepth } of hazards) {
    const gap = x - halfWidth - bow.x;
    const width = halfDepth + 0.8;
    // It is widest at the middle, so that is where it gets caught last.
    const isPast = gap < -bowLength - 0.3;
    if (gap > (isDazed ? 1.6 : 0.15) || isPast || Math.abs(bow.z - z) > width)
      continue;
    const side = bow.z < z ? -1 : 1;
    // Between something and the wall, there may be no room for a boat.
    const room = smugglerBoat.halfDepth - (side * z + halfDepth);
    const way = room > 1.6 ? side : -side;
    boat.z += (way * smugglerBoat.sliding) / stepsPerSecond;
  }
}

const noKeys: Input = { x: 0, z: 0, jump: false, shove: false };

interface Rowing extends Omit<BoatState, "pulls" | "rest"> {
  readonly keys: readonly [Input, Input];
  /** Where the one at the stern steers, from -1 to 1. */
  readonly helm: number;
  /** How much of their strength is left with so many people in the boat. */
  readonly load: number;
  /** Whether the other boat takes the water along here. */
  readonly isInWake: boolean;
}

/** Moves a boat by one step, with whatever its crew does. */
function row(boat: Pawn, rowing: Rowing) {
  const { oar, drag, sideDrag, spinDrag, alignment, rudder } = smugglerBoat;
  const { highestSpin, wake } = smugglerBoat;
  const { oars, keys, helm, load, isInWake } = rowing;
  const daze = Math.max(0, rowing.daze - 1);
  const second = 1 / stepsPerSecond;

  const [left, right] = [0, 1].map((side) => {
    const angle = oars[side] ?? -1;
    const isPulling = daze === 0 && (keys[side]?.jump ?? false);
    return {
      angle: isPulling
        ? Math.min(1, angle + oar.pull * second)
        : approach(angle, -1, oar.recover * second),
      strength: isPulling && angle < 1 ? findStrength(angle) : 0,
      brake: isPulling && angle >= 1 ? 1 : 0,
    };
  }) as [Pull, Pull];
  const isTogether =
    left.strength > 0 &&
    right.strength > 0 &&
    Math.abs(oars[0] - oars[1]) < oar.togetherness;

  const { ahead, aside } = speedsOf(boat);
  const push =
    (left.strength + right.strength) *
    oar.thrust *
    load *
    (isTogether ? 1 + oar.unison : 1);
  const loss = (drag + (left.brake + right.brake) * oar.brake) * ahead;
  const speed = ahead + (push - loss) * second;
  const drift = aside * (1 - sideDrag * second);

  // Whoever pulls on the left turns the bow to the right, which is towards the
  // camera, and that is a negative spin, see `turnBy`.
  const twist =
    (right.strength - left.strength) * oar.twist +
    (left.brake - right.brake) * oar.brakeTwist * ahead;
  const steering = -helm * rudder * Math.min(1, Math.max(0, ahead) / 2.5);
  const change =
    twist + steering + boat.facingZ * alignment - rowing.spin * spinDrag;
  const spin = Math.min(
    highestSpin,
    Math.max(-highestSpin, rowing.spin + change * second),
  );
  const turned = turnBy(boat, spin * second);

  const stream = isInWake ? wake.speed : 0;
  const { facingX, facingZ } = turned;
  const velocityX = facingX * speed + facingZ * drift;
  const velocityZ = facingZ * speed - facingX * drift;
  return {
    boat: {
      ...turned,
      velocityX,
      velocityZ,
      x: boat.x + (velocityX + stream) * second,
      z: boat.z + velocityZ * second,
    },
    oars: [left.angle, right.angle],
    spin,
    helm,
    daze,
  };
}

function isBehind(boat?: Pawn, other?: Pawn): boolean {
  if (!boat || !other) return false;
  const { to, halfWidth } = smugglerBoat.wake;
  // From the bow of the second one to the stern of the first one.
  const distance = other.x - boat.x - 2 * bowLength;
  return (
    distance > -bowLength &&
    distance < to &&
    Math.abs(other.z - boat.z) < halfWidth
  );
}

/**
 * Most of it is in the second half of the way. So long strokes are better than
 * many short ones, and nobody wins by hammering on a key.
 */
function findStrength(angle: number): number {
  const { best } = smugglerBoat.oar;
  const distance = (angle - best) / (1 + best);
  return 1 - distance * distance;
}

interface Pull {
  readonly angle: number;
  readonly strength: number;
  readonly brake: number;
}

function drawCrews(figureCount: number, random: Random): number[][] {
  const size = figureCount / 2;
  return [0, 1].map((team) => {
    const first = drawInteger(random, 0, size - 1);
    return Array.from(
      { length: size },
      (_, index) => ((index + first) % size) + team * size,
    );
  });
}

/** Both boats start next to each other, and nobody knows who gets which side. */
export function createBoats({ seed, crews }: SmugglerBoatDetails): Pawn[] {
  const pawns: Pawn[] = [];
  const side = seed % 2 === 0 ? 1 : -1;
  crews.forEach((crew, team) => {
    const boat: Pawn = {
      ...createPawn(0, side * (team === 0 ? -2 : 2)),
      facingX: 1,
      facingZ: 0,
    };
    crew.forEach((position, index) => {
      const bench = benches[index] ?? "STERN";
      pawns[position] = {
        ...boat,
        ...(index === 0 ? {} : placeOn(boat, benchPlaces[bench])),
        ride: {
          gauges: bench === "STERN" ? [0] : index === 0 ? [-1, 0] : [-1],
          marks: [
            packKeys(noKeys),
            ...(index === 0 ? [0] : []),
            ...(index === 0 && team === 0 ? [0] : []),
          ],
        },
      };
    });
  });
  return pawns;
}

export function createSmugglerBoatRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & { canal: Canal } {
  const details: SmugglerBoatDetails = {
    seed: drawInteger(random, 0, 2 ** 31 - 1),
    crews: drawCrews(figureCount, random),
  };
  const canal = new Canal(details);
  const pawns = createBoats(details);
  let latest: readonly Pawn[] = pawns;
  let endsAt = Infinity;
  let isOver = false;
  const wayOf = (team: number) =>
    latest[details.crews[team]?.[0] ?? -1]?.x ?? 0;

  return {
    canal,
    details,
    pawns,
    step: (before, inputs, step) => {
      const moved = canal.move(before, inputs, step);
      if (isOver) return moved;
      // From the moment on in which somebody arrives, nothing changes anymore.
      if (endsAt === Infinity) latest = moved;
      const isDecided = [0, 1].some((team) => canal.hasArrived(moved, team));
      if (isDecided && endsAt === Infinity) endsAt = step + smugglerBoat.runOut;
      isOver = step >= endsAt || step >= smugglerBoat.longest;
      return moved;
    },
    get isOver() {
      return isOver;
    },
    rank: () => {
      const [left = [], right = []] = details.crews.map((crew) =>
        crew.toSorted((one, other) => one - other),
      );
      const [first, second] = [wayOf(0), wayOf(1)];
      if (first === second) return [[...left, ...right]];
      return first > second ? [left, right] : [right, left];
    },
  };
}

/** Barges and buoys in turns, always with a way for both boats. */
function fillCanal(random: Random): Plan[] {
  const plans: Plan[] = [];
  const { length, barge, lock } = smugglerBoat;
  const add = (kind: Plan["kind"], x: number, z: number) =>
    plans.push({ id: plans.length, kind, x: round(x), z: round(z) });
  let isBarge = true;
  let lastSide = random() < 0.5 ? -1 : 1;
  for (let x = 17; x < length - 6; x += 9.5 + random() * 2.5) {
    // Everybody needs some room to get to the gate, and to get going again.
    if (Math.abs(x - lock.x) < 6) continue;
    // It takes a while until somebody gets there, and it keeps moving.
    const ahead = (barge.speed * x) / 3.6;
    // No barge ever comes through the gate, it lies in front of it.
    if (isBarge && x + ahead + barge.halfWidth < lock.x - 1) {
      // Right where one of the boats came from, so nobody gets past without
      // looking. Then it is the turn of the other side. Between it and the
      // wall, no boat fits, or two of them would get stuck there.
      lastSide = -lastSide;
      add("BARGE", x + ahead, lastSide * (2.9 + random() * 0.6));
    } else {
      // Between two of them, and next to the wall, there is room for a boat.
      const count = drawInteger(random, 2, 3);
      const from = count === 2 ? random() * 2 - 1 : 0;
      const distance = count === 2 ? 3.7 : 2.9;
      for (let buoy = 0; buoy < count; buoy++) {
        const z = (buoy - (count - 1) / 2) * distance + from;
        add("BUOY", x + (random() - 0.5) * 2.5, z);
      }
    }
    isBarge = !isBarge;
  }
  return plans;
}
