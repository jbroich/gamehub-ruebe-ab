// Schlittenfahrt: down the ramp of the cold store on baking trays. The ramp pulls
// everybody down by itself, faster and faster. Whoever rides one only says to
// which side, and a tray on ice does not care much about that. In the air, there
// is time for a turn, and whoever lands it well gets faster.

import {
  createPawn,
  idle,
  round,
  stepsPerSecond,
  type Input,
  type MovePawns,
  type Pawn,
} from "../movement.ts";
import { createRandom, drawInteger } from "../random.ts";
import { approach, packKeys, roundVehicle, unpackKeys } from "../vehicle.ts";
import {
  type Hazard,
  hazardKinds,
  type HazardKind,
  iceRamp,
  IceRamp,
  paceAt,
  placeOf,
} from "./ice-ramp.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";

/** Every number of the rules. Lengths are in meters, times in steps. */
export const trayRide = {
  /** Meters and seconds, as everywhere. How fast it goes is up to the ramp. */
  acceleration: 9,
  /** Whoever is behind gets a bit faster for every meter, so all stay together. */
  envy: 0.1,
  mostEnvy: 0.45,
  /** Both together make a tray at most so much faster. */
  mostHaste: 1.62,
  /** To the side. Letting go does not stop a tray, it only slides on. */
  steering: { speed: 5.9, acceleration: 18, slide: 3.4, inAir: 7 },
  /** What makes a tray faster, and for how many steps. */
  boost: { factor: 1.32, gloss: 28, trick: 28 },
  jump: { speed: 5.2, gravity: 17 },
  /**
   * Once around in the air. It takes so many steps, and whoever begins too late
   * lands across. While falling faster than this, a key waits for the ground.
   */
  trick: { steps: 13, latest: 4.5, wobbleSteps: 16, share: 0.6 },
  /** Whoever hits something flies off and slides after the tray. */
  crash: { steps: 27, share: 0.62, safeSteps: 16 },
  /** The leap to the side that rams somebody off their line. */
  ram: {
    speed: 5.4,
    /** What it leaves of the way down, so nobody does it all the time. */
    share: 0.8,
    steps: 10,
    coolDown: 40,
    reach: 3,
    push: 8,
    spinSteps: 18,
  },
  /** A key that was pressed too early waits for so many steps. */
  patience: 8,
  /** What the snow at the sides leaves of the speed. */
  snow: { hardFrom: 3.4, share: 0.6, bounce: 0.35 },
  /** After the first one arrived, the others have so much time left. */
  overtime: 5 * stepsPerSecond,
} as const;

/** What of a tray touches others and what stands in the way. */
export const trayRadius = 0.55;
/** Whoever only touches something with the side slips past it. */
const headOn = 0.62;
/** Whoever is this much higher touches nobody. */
const clearance = 0.45;
const passes = 3;

export interface TrayRideDetails {
  readonly seed: number;
  readonly figureCount: number;
}

export interface TrayState {
  /** For how many more steps it is faster than usual. */
  readonly boost: number;
  readonly keys: Input;
  /** Arrived as first, second and so on, or 0. */
  readonly place: number;
  /** What threw somebody off, as long as they are off. */
  readonly crash: HazardKind | undefined;
  /** For how many more steps nothing can happen to them. */
  readonly safe: number;
  /** For how many more steps the leap to the side rams somebody. */
  readonly ram: number;
  /** For how many more steps a key waits that was pressed too early. */
  readonly ramWait: number;
  /** For how many more steps they turn around in the air. */
  readonly trick: number;
  /** Whether they have turned all the way around, and only have to land. */
  readonly hasTurned: boolean;
}

export function readTray({ ride }: Pawn): TrayState {
  const [boost = 0] = ride?.gauges ?? [];
  const [
    keys = 4,
    place = 0,
    crash = 0,
    safe = 0,
    ram = 0,
    ramWait = 0,
    trick = 0,
    hasTurned = 0,
  ] = ride?.marks ?? [];
  return {
    boost,
    keys: unpackKeys(keys),
    place,
    crash: hazardKinds[crash - 1],
    safe,
    ram,
    ramWait,
    trick,
    hasTurned: hasTurned > 0,
  };
}

function writeTray(pawn: Pawn, state: TrayState): Pawn {
  const { boost, keys, place, crash, safe, ram, ramWait, trick } = state;
  const kind = crash ? hazardKinds.indexOf(crash) + 1 : 0;
  const turned = state.hasTurned ? 1 : 0;
  const marks = [
    packKeys(keys),
    place,
    kind,
    safe,
    ram,
    ramWait,
    trick,
    turned,
  ];
  return { ...pawn, ride: { gauges: [boost], marks } };
}

function changeTray(pawn: Pawn, changes: Partial<TrayState>): Pawn {
  return writeTray(pawn, { ...readTray(pawn), ...changes });
}

/** How far down the ramp somebody is. */
export function wayOf({ z }: Pick<Pawn, "z">): number {
  return 0 - z;
}

/** Whoever slides keeps the finger on the key for many steps. */
export function guessRider(pawn: Pawn): Input {
  return readTray(pawn).keys;
}

/** Moves everybody down the ramp, on the server as well as on the pages. */
export class TrayRun {
  readonly ramp: IceRamp;

  constructor({ seed, figureCount }: TrayRideDetails) {
    this.ramp = new IceRamp(seed, figureCount);
  }

  /** How high a tray lies at a place. */
  groundAt({ x, z }: Pick<Pawn, "x" | "z">): number {
    const way = 0 - z;
    return this.ramp.floorAt(way) + this.ramp.plankAt(way, x);
  }

  /** How far above the ice somebody flies. */
  heightOf(pawn: Pawn): number {
    const height = pawn.y - this.ramp.floorAt(wayOf(pawn));
    // Everything travels in whole millimeters.
    return height < 0.004 ? 0 : height;
  }

  /** Moves all trays by one step. */
  readonly move: MovePawns = (pawns, inputs, step) => {
    const first = Math.max(...pawns.map(wayOf));
    const moved = pawns.map((pawn, position) =>
      this.#slide(listen(pawn, inputs[position]), first),
    );
    ram(moved);
    this.#touch(moved);
    return arrive(
      moved.map((pawn, position) =>
        this.#meet(this.#keepInside(pawn), pawns[position] ?? pawn, step),
      ),
    ).map(roundVehicle);
  };

  #slide(pawn: Pawn, first: number): Pawn {
    const tray = readTray(pawn);
    const way = wayOf(pawn);
    const height = this.heightOf(pawn);
    const isInAir = pawn.velocityY !== 0;
    const staggerSteps = Math.max(0, pawn.staggerSteps - 1);
    const next: Pawn = {
      ...pawn,
      staggerSteps,
      shoveCoolDownSteps: Math.max(0, pawn.shoveCoolDownSteps - 1),
    };
    if (staggerSteps === 0) delete next.shovedBy;
    const crash = staggerSteps > 0 ? tray.crash : undefined;
    const isSteering = staggerSteps === 0 && tray.place === 0;

    const { steering } = trayRide;
    const side = isSteering ? tray.keys.x : 0;
    // Bends come faster further down, so a tray has to answer faster there.
    const haste = paceAt(way) / iceRamp.pace.top;
    if (crash) {
      // Whoever lies on the belly at least follows the bend.
      const lean = this.ramp.leanAt(way) * trayRide.crash.share * paceAt(way);
      next.velocityX = approach(pawn.velocityX, lean, 0.4);
    } else if (side !== 0) {
      const change = isInAir ? steering.inAir : steering.acceleration * haste;
      const isFaster = pawn.velocityX * side > steering.speed * haste;
      const rate = isFaster ? steering.slide : change;
      next.velocityX = approach(
        pawn.velocityX,
        side * steering.speed * haste,
        rate / stepsPerSecond,
      );
    } else if (!isInAir) {
      const slide = steering.slide * (tray.place > 0 ? 2 : 1);
      next.velocityX = approach(pawn.velocityX, 0, slide / stepsPerSecond);
    }
    const wanted = this.#findSpeed(next, { ...tray, crash }, first);
    const change =
      (tray.place > 0 ? 16 : trayRide.acceleration) / stepsPerSecond;
    next.velocityZ = -approach(-pawn.velocityZ, wanted, change);
    next.x += next.velocityX / stepsPerSecond;
    next.z += next.velocityZ / stepsPerSecond;
    // A tray turns to where it slides, and a bit further to where it shall go.
    const turn = (next.velocityX + 1.6 * side) / 9;
    const length = Math.sqrt(1 + turn * turn);
    next.facingX = turn / length;
    next.facingZ = -1 / length;

    const boost = Math.max(0, tray.boost - 1);
    const moved = this.#fly(next, height, isInAir);
    const trick = Math.max(0, tray.trick - 1);
    const isOnGloss =
      isSteering &&
      moved.velocityY === 0 &&
      this.ramp.isGloss(wayOf(moved), moved.x);
    const slid = writeTray(moved, {
      ...tray,
      crash,
      boost: isOnGloss ? Math.max(boost, trayRide.boost.gloss) : boost,
      trick,
      hasTurned: tray.hasTurned || (tray.trick > 0 && trick === 0),
      safe: Math.max(0, tray.safe - 1),
      ram: Math.max(0, tray.ram - 1),
      ramWait: Math.max(0, tray.ramWait - 1),
    });
    return isInAir && moved.velocityY === 0 ? land(slid) : slid;
  }

  /** Planks lift a tray, and where they end, it flies. */
  #fly(pawn: Pawn, height: number, isInAir: boolean): Pawn {
    const way = wayOf(pawn);
    const floor = this.ramp.floorAt(way);
    const plank = this.ramp.plankAt(way, pawn.x);
    const { speed, gravity } = trayRide.jump;
    if (!isInAir) {
      // Nobody climbs onto the planks from the side.
      const isLifted = height - plank > 0.12;
      if (!isLifted) return { ...pawn, y: floor + plank, velocityY: 0 };
      const isCrashed = readTray(pawn).crash !== undefined;
      const velocityY = isCrashed || height < 0.3 ? 0.5 : speed;
      return { ...pawn, y: floor + height, velocityY };
    }
    const velocityY = pawn.velocityY - gravity / stepsPerSecond;
    const next = height + velocityY / stepsPerSecond;
    return next <= plank
      ? { ...pawn, y: floor + plank, velocityY: 0 }
      : // Not even at the highest point does anybody stand on something.
        { ...pawn, y: floor + next, velocityY: velocityY || -0.001 };
  }

  #findSpeed(
    pawn: Pawn,
    { place, crash, boost }: TrayState,
    first: number,
  ): number {
    const { envy, mostEnvy, mostHaste } = trayRide;
    const way = wayOf(pawn);
    const speed = paceAt(way);
    if (place > 0) {
      // Straight into the boxes, where everybody gets a hole of their own.
      const end = iceRamp.length + iceRamp.runOut + 1.2 * ((place * 2) % 3);
      return way < end ? speed * Math.min(1, 0.35 + (end - way) / 3) : 0;
    }
    if (crash) return trayRide.crash.share * speed;
    const haste = 1 + Math.min(mostEnvy, (first - way) * envy);
    const boosted = haste * (boost > 0 ? trayRide.boost.factor : 1);
    return speed * Math.min(mostHaste, boosted);
  }

  /** Trays push each other. Nobody who lies on the ice is in the way. */
  #touch(moved: Pawn[]): void {
    const isThere = moved.map(
      (pawn) => readTray(pawn).crash === undefined && !isGhost(pawn),
    );
    for (let pass = 0; pass < passes; pass++) {
      moved.forEach((one, index) => {
        for (let other = index + 1; other < moved.length; other++) {
          const target = moved[other];
          if (!target || !isThere[index] || !isThere[other]) continue;
          push(one, target);
        }
      });
    }
  }

  /** The snow at both sides is soft, but it is still a wall. */
  #keepInside(pawn: Pawn): Pawn {
    const way = wayOf(pawn);
    const { snow } = trayRide;
    const limit = this.ramp.halfWidth - trayRadius;
    const aside = pawn.x - this.ramp.centerAt(way);
    if (Math.abs(aside) <= limit) return pawn;
    const side = aside < 0 ? -1 : 1;
    const along = this.ramp.leanAt(way) * -pawn.velocityZ;
    const speed = (pawn.velocityX - along) * side;
    const next = { ...pawn, x: this.ramp.centerAt(way) + side * limit };
    if (speed <= 0) return next;
    next.velocityX = along - side * speed * snow.bounce;
    const isHard = speed > snow.hardFrom;
    next.velocityZ *= isHard ? snow.share : 0.985;
    return next;
  }

  #meet(pawn: Pawn, before: Pawn, step: number): Pawn {
    const { place, crash, safe } = readTray(pawn);
    if (place > 0 || crash || safe > 0) return pawn;
    const way = wayOf(pawn);
    let next = pawn;
    for (const hazard of this.ramp.hazards) {
      if (Math.abs(hazard.way - way) > 4) continue;
      next = this.#meetOne(next, before, hazard, step);
      if (readTray(next).crash) return next;
    }
    return next;
  }

  #meetOne(pawn: Pawn, before: Pawn, hazard: Hazard, step: number): Pawn {
    const way = wayOf(pawn);
    if (hazard.kind === "GAP") {
      const isPast =
        way > hazard.way + 0.2 && wayOf(before) <= hazard.way + 0.2;
      const isLow = this.heightOf(pawn) < 0.15 && pawn.velocityY === 0;
      return isPast && isLow ? crashInto(pawn, hazard) : pawn;
    }
    const aside = pawn.x - placeOf(hazard, step);
    const behind = way - hazard.way;
    if (hazard.kind === "HAM") {
      const reach = iceRamp.ham.radius + trayRadius - 0.1;
      const isHit = aside * aside + behind * behind < reach * reach;
      return isHit ? crashInto(pawn, hazard, Math.sign(aside)) : pawn;
    }
    const isBlock = hazard.kind === "BLOCK";
    const halfWidth = isBlock ? iceRamp.block : hazard.halfWidth;
    const halfDepth = isBlock ? iceRamp.block : iceRamp.forklift.halfDepth;
    const beyondX = Math.abs(aside) - halfWidth;
    const beyondWay = Math.abs(behind) - halfDepth;
    const [x, z] = [Math.max(0, beyondX), Math.max(0, beyondWay)];
    const distance = Math.sqrt(x * x + z * z);
    if (distance >= trayRadius) return pawn;
    const isInFront = behind < 0 && beyondWay > -0.45;
    const isHeadOn = distance === 0 ? isInFront : z / distance > headOn;
    if (isInFront && isHeadOn) return crashInto(pawn, hazard);
    // Along its side, which costs nothing but a bit of paint.
    const side = aside < 0 ? -1 : 1;
    const missing = trayRadius - Math.max(beyondX, 0);
    const isTowards = pawn.velocityX * side < 0;
    return {
      ...pawn,
      x: pawn.x + side * Math.min(missing, 0.25),
      velocityX: isTowards ? -0.3 * pawn.velocityX : pawn.velocityX,
    };
  }
}

/** Whoever has just climbed back onto the tray. */
function isGhost(pawn: Pawn): boolean {
  return readTray(pawn).safe > 0;
}

/** Turns the keys into wishes. Without any news, everybody keeps theirs. */
function listen(pawn: Pawn, input: Input | undefined): Pawn {
  const before = readTray(pawn);
  let { keys, ramWait } = before;
  // A press must not be lost because it was a bit late.
  for (const wish of input ? [...(input.missed ?? []), input] : []) {
    const isPressed = (one: Input) => one.jump || one.shove;
    if (isPressed(wish) && !isPressed(keys)) ramWait = trayRide.patience;
    keys = { ...idle, x: Math.sign(wish.x), jump: isPressed(wish) };
  }
  return writeTray(pawn, { ...before, keys, ramWait });
}

function crashInto(pawn: Pawn, { kind }: Hazard, side = 0): Pawn {
  const { steps, share, safeSteps } = trayRide.crash;
  const speed = share * paceAt(wayOf(pawn));
  const { shovedBy: _, ...others } = pawn;
  return changeTray(
    {
      ...others,
      velocityX: 0.3 * pawn.velocityX + 1.6 * side,
      velocityZ: Math.max(pawn.velocityZ, -speed),
      staggerSteps: steps,
    },
    {
      crash: kind,
      boost: 0,
      ram: 0,
      safe: steps + safeSteps,
      trick: 0,
      hasTurned: false,
    },
  );
}

/** Whoever has turned all the way around gets faster, whoever has not wobbles. */
function land(pawn: Pawn): Pawn {
  const { trick, hasTurned, boost } = readTray(pawn);
  if (hasTurned) {
    const faster = Math.max(boost, trayRide.boost.trick);
    return changeTray(pawn, { hasTurned: false, boost: faster });
  }
  if (trick === 0) return pawn;
  const { wobbleSteps, share } = trayRide.trick;
  return changeTray(
    {
      ...pawn,
      velocityZ: pawn.velocityZ * share,
      staggerSteps: wobbleSteps,
    },
    { trick: 0, boost: 0 },
  );
}

/** Whether somebody is in the air for long enough to begin a turn. */
function isTurnable(pawn: Pawn): boolean {
  const { place, crash, trick, hasTurned } = readTray(pawn);
  return (
    pawn.velocityY !== 0 &&
    pawn.velocityY > -trayRide.trick.latest &&
    pawn.staggerSteps === 0 &&
    place === 0 &&
    !crash &&
    trick === 0 &&
    !hasTurned
  );
}

/** Whoever presses the key throws the tray to the side, or around in the air. */
function ram(moved: Pawn[]): void {
  const { speed, share, steps, coolDown, reach } = trayRide.ram;
  moved.forEach((pawn, position) => {
    const { keys, ramWait, place } = readTray(pawn);
    if (ramWait > 0 && isTurnable(pawn)) {
      const { steps: turn } = trayRide.trick;
      moved[position] = changeTray(pawn, { trick: turn, ramWait: 0 });
      return;
    }
    const isAble =
      ramWait > 0 &&
      place === 0 &&
      pawn.shoveCoolDownSteps === 0 &&
      pawn.staggerSteps === 0 &&
      pawn.velocityY === 0;
    if (!isAble) return;
    let side = keys.x;
    if (side === 0) {
      // Nobody has the time to aim, so it goes for whoever is closest.
      const [closest] = moved
        .filter((other, index) => {
          const isAlongside = Math.abs(other.z - pawn.z) < 1.8;
          const isClose = Math.abs(other.x - pawn.x) < reach;
          return index !== position && isAlongside && isClose;
        })
        .toSorted(
          (one, other) => Math.abs(one.x - pawn.x) - Math.abs(other.x - pawn.x),
        );
      side = closest ? Math.sign(closest.x - pawn.x) || 1 : 0;
    }
    moved[position] = changeTray(
      {
        ...pawn,
        velocityX:
          side === 0
            ? pawn.velocityX
            : side * Math.max(speed, Math.min(7.5, side * pawn.velocityX + 3)),
        velocityZ: pawn.velocityZ * (side === 0 ? 1 : share),
        shoveCoolDownSteps: coolDown,
      },
      { ram: side === 0 ? 0 : steps, ramWait: 0 },
    );
  });
  for (const [index, pawn] of moved.entries()) {
    if (readTray(pawn).ram === 0) continue;
    for (const [other, target] of moved.entries()) {
      if (other === index || !isRammed(pawn, target)) continue;
      const side = Math.sign(target.x - pawn.x) || 1;
      // Two at the same time bounce off each other, and nobody spins.
      const isClash =
        readTray(target).ram > 0 && target.velocityX * pawn.velocityX < 0;
      const { push: strength, spinSteps } = trayRide.ram;
      moved[index] = changeTray(
        { ...pawn, velocityX: isClash ? -3 * side : 0.2 * pawn.velocityX },
        { ram: 0 },
      );
      moved[other] = changeTray(
        {
          ...target,
          velocityX: side * (isClash ? 3 : strength),
          ...(!isClash && { staggerSteps: spinSteps, shovedBy: index }),
        },
        { ram: 0 },
      );
      break;
    }
  }
}

function isRammed(pawn: Pawn, target: Pawn): boolean {
  const { place, crash, safe } = readTray(target);
  if (place > 0 || crash || safe > 0) return false;
  if (target.staggerSteps > 0 || pawn.staggerSteps > 0) return false;
  const [x, z] = [target.x - pawn.x, target.z - pawn.z];
  return (
    Math.abs(target.y - pawn.y) < clearance + 0.5 &&
    pawn.velocityX * x > 0 &&
    Math.sqrt(x * x + z * z) < 2 * trayRadius + 0.3
  );
}

/** Lets two trays bounce off each other. Both are changed in place. */
function push(one: Pawn, other: Pawn): void {
  const [missingX, missingZ] = [other.x - one.x, other.z - one.z];
  const distance = Math.sqrt(missingX * missingX + missingZ * missingZ);
  const overlap = 2 * trayRadius - distance;
  if (overlap <= 0 || Math.abs(one.y - other.y) > clearance + 0.4) return;
  // Two in a row part to the sides, or they would stop each other.
  const x = distance > 0 ? missingX / distance : 1;
  const z = distance > 0 ? missingZ / distance : 0;
  one.x -= (x * overlap) / 2;
  other.x += (x * overlap) / 2;
  one.z -= (z * overlap) / 2;
  other.z += (z * overlap) / 2;
  const closing =
    (one.velocityX - other.velocityX) * x +
    (one.velocityZ - other.velocityZ) * z;
  if (closing <= 0) return;
  // Weight counts for both, and a bit of the blow makes them fly apart.
  const change = 0.72 * closing;
  one.velocityX -= x * change;
  other.velocityX += x * change;
  one.velocityZ -= z * change;
  other.velocityZ += z * change;
}

/** Gives a place to everybody who gets to the line in this step. */
function arrive(pawns: readonly Pawn[]): Pawn[] {
  const isNew = (pawn: Pawn) =>
    wayOf(pawn) >= iceRamp.length && readTray(pawn).place === 0;
  const known = pawns.filter((pawn) => readTray(pawn).place > 0).length;
  return pawns.map((pawn) => {
    if (!isNew(pawn)) return pawn;
    // Whoever is further by a nose was here first.
    const faster = pawns.filter((other) => isNew(other) && other.z < pawn.z);
    const place = known + faster.length + 1;
    const { shovedBy: _, ...others } = pawn;
    // Even whoever arrives on the belly has arrived.
    return changeTray(
      { ...others, staggerSteps: 0 },
      {
        place,
        boost: 0,
        crash: undefined,
        ram: 0,
        trick: 0,
        hasTurned: false,
      },
    );
  });
}

/** Side by side at the top. The seed decides who gets which place. */
export function createTrays(details: TrayRideDetails, startWay = 0): Pawn[] {
  const { seed, figureCount } = details;
  const random = createRandom(seed + 1);
  const run = new TrayRun(details);
  const { halfWidth } = run.ramp;
  const places = Array.from({ length: figureCount }, (_, place) => place);
  return Array.from({ length: figureCount }, () => {
    const [place = 0] = places.splice(
      drawInteger(random, 0, places.length - 1),
      1,
    );
    const share = ((place + 0.5) / figureCount) * 2 - 1;
    const x = run.ramp.centerAt(startWay) + share * (halfWidth - 0.4);
    const pawn = createPawn(x, 0 - startWay);
    const y = round(run.groundAt(pawn));
    return writeTray(
      { ...pawn, y, facingX: 0, facingZ: -1 },
      { ...readTray(pawn), keys: idle },
    );
  });
}

export function createTrayRideRules(
  { figureCount, random }: MinigameStart,
  startWay = 0,
): MinigameRules & { run: TrayRun } {
  const seed = drawInteger(random, 0, 2 ** 31 - 1);
  const details: TrayRideDetails = { seed, figureCount };
  const run = new TrayRun(details);
  const start = createTrays(details, startWay);
  let latest: readonly Pawn[] = start;
  let endsAt = Infinity;
  let isOver = false;

  return {
    run,
    details,
    pawns: start,
    step: (pawns, inputs, step) => {
      const moved = run.move(pawns, inputs, step);
      if (isOver) return moved;
      latest = moved;
      const places = moved.map((pawn) => readTray(pawn).place);
      if (places.includes(1) && endsAt === Infinity) {
        endsAt = step + trayRide.overtime;
      }
      // Whoever is at the bottom still wants to crash into the boxes.
      const isAtRest = moved.every(
        ({ velocityZ }, position) => places[position] && velocityZ === 0,
      );
      isOver = isAtRest || step >= endsAt;
      return moved;
    },
    get isOver() {
      return isOver;
    },
    rank: () => rankTrays(latest),
  };
}

/** Whoever arrived first, and then whoever got furthest. */
export function rankTrays(pawns: readonly Pawn[]): number[][] {
  const scores = pawns.map((pawn) => {
    const { place } = readTray(pawn);
    return place > 0 ? 1e6 - place : wayOf(pawn);
  });
  return [...new Set(scores)]
    .toSorted((one, other) => other - one)
    .map((score) =>
      [...scores.keys()].filter((position) => scores[position] === score),
    );
}
