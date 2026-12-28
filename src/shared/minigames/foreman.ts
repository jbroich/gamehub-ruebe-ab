// Schichtleiter: the shift management sits in cabins above a conveyor belt and
// drops things onto it, the crew runs, jumps and dodges. If anybody of the crew
// is still on the belt when the shift ends, the whole crew wins.

import {
  bodyRadius,
  createPawn,
  hasFallen,
  idle,
  movePawns,
  round,
  shoveCoolDown,
  stepsPerSecond,
  type Arena,
  type Input,
  type MovePawns,
  type Obstacle,
  type Pawn,
} from "../movement.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";
import { countSmallerTeam } from "./teams.ts";
import { brakeLanding, findDistance, goods, takeOut } from "./track.ts";

/** Every number of the rules. Lengths are in meters, speeds in meters per second. */
export const foreman = {
  /** The part of the belt where the crew runs, centered at 0. */
  halfWidth: 4.2,
  laneCount: 4,
  laneWidth: 1.5,
  /** The crew starts here, with some room behind it to find the keys. */
  startX: 2.4,
  /** Below the first cabin. From here on, things move along with the belt. */
  dropX: 6.4,
  /** Every cabin has a rail of its own, so far behind the one before. */
  railDistance: 2.3,
  cabinHeight: 2.8,
  startSpeed: 2.8,
  warmUpSeconds: 8,
  warmUpAcceleration: 0.2,
  /**
   * For the last third of the shift, the belt outruns the crew. Whoever got to
   * the front in time has enough in reserve, and nobody else does.
   */
  acceleration: 0.05,
  shiftSeconds: 32,
  ...goods,
  /** Nobody jumps over that, so it costs more. */
  fridge: { halfWidth: 0.55, halfDepth: 0.6, height: 1.75 },
  /** Barrels roll, so they are this much faster than the belt. */
  barrelSpeed: 1.3,
  /** Every so many light things, one is a barrel. */
  barrelEvery: 3,
  /** So long, a thing dangles below the cabin before it falls. */
  dangleSteps: 9,
  fallSteps: 14,
  /** What a cabin has in store at most, and at the beginning. */
  mostStore: 5,
  firstStore: 3,
  prices: { light: 1, heavy: 3 },
  /** Between two things out of the same cabin. */
  dropPause: 11,
  /** So close along the belt, two things count as next to each other. */
  wallDepth: 2.4,
  /** So many lanes always stay free of what nobody can jump over. */
  fewestOpenLanes: 2,
  /** Between two things on the same lane. */
  laneGap: 2.2,
  /** Pages have to know that the belt stops before it does. */
  runOutSteps: 20,
} as const;

/** Behind the end of the belt, everybody still sees things fall down. */
const goneX = -(foreman.halfWidth + 1.8);
/** How far something light reaches down that hangs below a cabin. */
const hangingLength = 1.15;
/** From letting go until something lies on the belt. */
const landingSteps = foreman.dangleSteps + foreman.fallSteps;
const halfDepth = (foreman.laneCount * foreman.laneWidth) / 2;
/** Nobody ever looks at more steps than these at the same time. */
const mostKnown = 16;
/** Whoever is pulled back this far falls off the belt. */
export const endX = -(foreman.halfWidth - bodyRadius);
/** Whoever gets this far cannot run any further. */
export const frontX = foreman.halfWidth - bodyRadius;
export const shiftSteps = foreman.shiftSeconds * stepsPerSecond;

/**
 * After so many steps, a cabin gets something new, by the number of figures.
 * Found with simulated games, so that both sides win about equally often.
 */
export const refillStepsOf: Readonly<Record<number, number>> = {
  4: 18,
  6: 39,
};

export type GoodsKind = "CRATE" | "BARREL" | "FRIDGE";

/** Something that was dropped. */
export interface Drop {
  readonly id: number;
  readonly kind: GoodsKind;
  readonly cabin: number;
  readonly lane: number;
  /** In which step the cabin let go of it. */
  readonly step: number;
}

/** What a cabin had in store at one moment. It gets more on its own. */
export interface Store {
  readonly count: number;
  readonly since: number;
}

/** What pages have to know. Everything else follows from the number of the step. */
export interface ForemanDetails {
  figureCount: number;
  /** Everything that is falling or still on the belt, in this order. */
  drops: readonly Drop[];
  /** Of every cabin. */
  stores: readonly Store[];
  /** How many light things were dropped so far, which decides what comes next. */
  lightCount: number;
  /** The last step in which the belt moves, known shortly before. */
  stopsAt?: number;
}

export interface BeltThing extends Obstacle {
  /** Stays the same while the thing is there. */
  readonly id: number;
  readonly kind: GoodsKind;
  /** How high above the belt it still is. */
  readonly y: number;
}

/** Where whatever a cabin drops comes down. */
export function findDropX(cabin: number): number {
  return foreman.dropX + cabin * foreman.railDistance;
}

export function findLaneZ(lane: number): number {
  return (lane + 0.5) * foreman.laneWidth - halfDepth;
}

/** The lane below a cabin. */
export function findLane({ z }: Pawn): number {
  const lane = Math.floor((z + halfDepth) / foreman.laneWidth);
  return Math.min(foreman.laneCount - 1, Math.max(0, lane));
}

/** The belt, everything on it, and what the cabins have in store. */
export class Shift {
  /** The first figures sit in the cabins, all others are on the belt. */
  readonly leaderCount: number;
  readonly #refillSteps: number;
  #stopsAt = shiftSteps;
  #drops: readonly Drop[] = [];
  #stores: readonly Store[];
  #lightCount = 0;
  /**
   * What was already calculated, by the number of the step. Bots, rules and the
   * scene all ask for the same few steps.
   */
  readonly #known = new Map<number, readonly BeltThing[]>();

  constructor(figureCount: number) {
    const refillSteps = refillStepsOf[figureCount];
    if (!refillSteps) throw new RangeError(`${figureCount} cannot work here`);
    this.#refillSteps = refillSteps;
    this.leaderCount = countSmallerTeam(figureCount);
    this.#stores = Array.from({ length: this.leaderCount }, () => ({
      count: foreman.firstStore,
      since: 0,
    }));
  }

  /** What pages need to come to the same result. */
  get news(): Omit<ForemanDetails, "figureCount"> {
    return {
      drops: this.#drops,
      stores: this.#stores,
      lightCount: this.#lightCount,
      ...(this.#stopsAt !== shiftSteps && { stopsAt: this.#stopsAt }),
    };
  }

  /** Takes over what the server says. */
  update({ drops, stores, lightCount, stopsAt }: ForemanDetails): void {
    this.#drops = drops;
    this.#stores = stores;
    this.#lightCount = lightCount;
    this.#stopsAt = stopsAt ?? shiftSteps;
    this.#known.clear();
  }

  /** The last step in which the belt moves. */
  get stopsAt(): number {
    return this.#stopsAt;
  }

  stopAt(step: number): void {
    this.#stopsAt = Math.min(shiftSteps, step);
    this.#known.clear();
  }

  /** How far the belt has moved since the start, in whole millimeters. */
  distanceAt(step: number): number {
    const moving = Math.min(Math.max(0, step), this.#stopsAt);
    return findDistance(foreman, moving / stepsPerSecond);
  }

  speedAt(step: number): number {
    const moved = this.distanceAt(step) - this.distanceAt(step - 1);
    return round(moved * stepsPerSecond);
  }

  /** What a cabin has in store, with fractions while the next thing arrives. */
  storeAt(cabin: number, step: number): number {
    const store = this.#stores[cabin];
    if (!store) return 0;
    const fresh = Math.max(0, step - store.since) / this.#refillSteps;
    return Math.min(foreman.mostStore, store.count + fresh);
  }

  /** What hangs below all cabins at the moment. */
  get nextLight(): GoodsKind {
    const isBarrel = (this.#lightCount + 1) % foreman.barrelEvery === 0;
    return isBarrel ? "BARREL" : "CRATE";
  }

  /** Everything that falls or lies on the belt, in the order it was dropped. */
  thingsAt(step: number): readonly BeltThing[] {
    const known = this.#known.get(step);
    if (known) return known;
    if (this.#known.size >= mostKnown) this.#known.clear();
    const things = this.#findThings(step).filter(({ x }) => x > goneX);
    this.#known.set(step, things);
    return things;
  }

  #findThings(step: number): BeltThing[] {
    const dropped = this.#drops.filter((drop) => drop.step <= step);
    const places = new Map(
      Array.from({ length: foreman.laneCount }, (_, lane) =>
        this.#queueUp(
          dropped.filter((drop) => drop.lane === lane),
          step,
        ),
      ).flatMap((queue) => queue.map(({ id, x }) => [id, x] as const)),
    );
    return dropped.map(({ id, kind, cabin, lane, step: droppedAt }) => ({
      id,
      kind,
      // Whatever is not on the belt yet is still below its cabin.
      x: places.get(id) ?? findDropX(cabin),
      y: round(heightAt(step - droppedAt)),
      z: findLaneZ(lane),
      ...sizeOf(kind),
    }));
  }

  /**
   * Where everything on one lane is that has landed. Barrels roll until they
   * catch up with something, and from then on they are stopped by it. So what is
   * further ahead has to come first, even if it was dropped later.
   */
  #queueUp(drops: readonly Drop[], step: number): { id: number; x: number }[] {
    let queue: readonly Drop[] = [];
    const findPlaces = (now: number) => {
      let ahead: { x: number; halfWidth: number } | undefined;
      return queue.map((drop) => {
        const { halfWidth } = sizeOf(drop.kind);
        const rolled = this.#rollTo(drop, now);
        const closest = ahead ? ahead.x + ahead.halfWidth + halfWidth : rolled;
        ahead = { x: round(Math.max(closest, rolled)), halfWidth };
        return { id: drop.id, x: ahead.x };
      });
    };
    for (const drop of drops) {
      const landsAt = drop.step + landingSteps;
      if (landsAt > step) break;
      const x = findDropX(drop.cabin);
      const behind = findPlaces(landsAt).findIndex((other) => other.x > x);
      queue = queue.toSpliced(behind < 0 ? queue.length : behind, 0, drop);
    }
    return findPlaces(step);
  }

  /** Where something would be without anything else on its lane. */
  #rollTo({ kind, cabin, step: droppedAt }: Drop, step: number): number {
    const moved =
      this.distanceAt(step) - this.distanceAt(droppedAt + landingSteps);
    const pace = kind === "BARREL" ? foreman.barrelSpeed : 1;
    return findDropX(cabin) - moved * pace;
  }

  /**
   * Whether a cabin may drop something onto a lane now. Nobody ever stands in
   * front of a wall that is too high to jump over.
   */
  canDrop(cabin: number, lane: number, isHeavy: boolean, step: number) {
    const { prices, wallDepth, laneGap, laneCount } = foreman;
    const price = isHeavy ? prices.heavy : prices.light;
    if (this.storeAt(cabin, step) < price) return false;
    const x = findDropX(cabin);
    const z = findLaneZ(lane);
    // What counts is what will be there by the time it lands.
    const close = this.thingsAt(step + landingSteps).filter(
      (thing) => Math.abs(thing.x - x) < wallDepth,
    );
    const isBusy = close.some(
      (thing) => thing.z === z && Math.abs(thing.x - x) < laneGap,
    );
    // Crates can be jumped over, so a wall only consists of heavy things.
    const wall = close.filter(({ kind }) => isHeavy && kind === "FRIDGE");
    const lanes = new Set([...wall.map((thing) => thing.z), z]);
    return !isBusy && lanes.size <= laneCount - foreman.fewestOpenLanes;
  }

  /** Only the server does this. Pages hear about it. */
  drop(cabin: number, lane: number, isHeavy: boolean, step: number): void {
    const { prices } = foreman;
    const id = (this.#drops.at(-1)?.id ?? -1) + 1;
    const kind = isHeavy ? "FRIDGE" : this.nextLight;
    const left =
      this.storeAt(cabin, step) - (isHeavy ? prices.heavy : prices.light);
    this.#stores = this.#stores.map((store, index) =>
      index === cabin ? { count: round(left), since: step } : store,
    );
    if (!isHeavy) this.#lightCount++;
    // Whatever is gone may still hold up a barrel that is not.
    const there = new Set(
      this.#findThings(step)
        .filter(({ x }) => x > goneX - 2)
        .map((thing) => thing.id),
    );
    this.#drops = [
      ...this.#drops.filter((drop) => there.has(drop.id)),
      { id, kind, cabin, lane, step },
    ];
    this.#known.clear();
  }

  /** Moves all pawns by one step. Whoever comes to the end of the belt is out. */
  readonly move: MovePawns = (pawns, inputs, step) => {
    const crew = this.#moveCrew(
      pawns.slice(this.leaderCount),
      inputs.slice(this.leaderCount),
      step,
    );
    const leaders = pawns
      .slice(0, this.leaderCount)
      .map((pawn, cabin) => this.#moveLeader(pawn, inputs[cabin], cabin, step));
    return [...leaders, ...crew];
  };

  #moveLeader(
    pawn: Pawn,
    { z, jump, shove }: Input = idle,
    cabin: number,
    step: number,
  ): Pawn {
    const wish = { ...idle, z };
    // On its rail, a cabin moves like somebody who walks.
    const [moved = pawn] = movePawns([{ ...pawn, y: 0 }], [wish], cabins);
    const pause = shoveCoolDown - foreman.dropPause;
    const isReady = pawn.shoveCoolDownSteps <= pause && step <= this.#stopsAt;
    const wantsToDrop = jump || shove;
    // The heavy one comes first, for whoever presses everything at once.
    const drops =
      isReady &&
      wantsToDrop &&
      this.canDrop(cabin, findLane(moved), shove, step);
    return {
      ...moved,
      x: findDropX(cabin),
      y: foreman.cabinHeight,
      velocityY: 0,
      // Towards the players, because the boss keeps an eye on everybody.
      facingX: 0,
      facingZ: 1,
      shoveCoolDownSteps: drops
        ? shoveCoolDown
        : Math.max(0, pawn.shoveCoolDownSteps - 1),
    };
  }

  #moveCrew(
    pawns: readonly Pawn[],
    inputs: readonly Input[],
    step: number,
  ): Pawn[] {
    const arena: Arena = {
      halfWidth: foreman.halfWidth,
      halfDepth,
      edge: "WALL",
      obstacles: this.thingsAt(step).filter(({ y }) => y === 0),
    };
    const distance = this.distanceAt(step) - this.distanceAt(step - 1);
    const carried = pawns.map((pawn) =>
      hasFallen(pawn) ? pawn : { ...pawn, x: pawn.x - distance },
    );
    const speed = this.speedAt(step);
    // Whoever is shoved has to know by whom, and the leaders come first.
    const positions = pawns.map((_, index) => index + this.leaderCount);
    const everybody = movePawns(carried, inputs, arena, positions);
    return everybody.map((moved, position) => {
      if (hasFallen(moved)) return moved;
      if (moved.x <= endX && distance > 0) return takeOut(moved);
      const pawn = brakeLanding(pawns[position], moved);
      // Whoever runs on the spot keeps up with the belt. Other pages have to
      // know that, to guess what happens next.
      return pawn.x === frontX ? { ...pawn, velocityX: speed } : pawn;
    });
  }
}

/** The leaders come first. Everybody else stands side by side on the belt. */
export function createForemanPawns(figureCount: number): Pawn[] {
  const leaderCount = countSmallerTeam(figureCount);
  const crewCount = figureCount - leaderCount;
  const spread = (count: number, index: number) =>
    (index - (count - 1) / 2) * ((2 * halfDepth) / Math.max(count, 2));
  return Array.from({ length: figureCount }, (_, position) => {
    if (position < leaderCount) {
      const z = spread(leaderCount, position);
      const pawn = createPawn(findDropX(position), z);
      return { ...pawn, y: foreman.cabinHeight };
    }
    const z = spread(crewCount, position - leaderCount);
    // Everybody looks to where they will run.
    return { ...createPawn(foreman.startX, z), facingX: 1, facingZ: 0 };
  });
}

export function createForemanRules({
  figureCount,
}: Pick<MinigameStart, "figureCount">): MinigameRules & { shift: Shift } {
  const shift = new Shift(figureCount);
  const { leaderCount } = shift;
  const everybody = Array.from({ length: figureCount }, (_, index) => index);
  const leaders = everybody.slice(0, leaderCount);
  const crew = everybody.slice(leaderCount);
  let isCrewGone = false;
  let isShiftOver = false;

  return {
    shift,
    pawns: createForemanPawns(figureCount),
    get details(): ForemanDetails {
      return { figureCount, ...shift.news };
    },
    step: (pawns, inputs, step) => {
      const moved = shift.move(pawns, inputs, step);
      moved.slice(0, leaderCount).forEach((pawn, cabin) => {
        // Only now is it clear who dropped something in this step.
        if (pawn.shoveCoolDownSteps !== shoveCoolDown) return;
        const isHeavy = inputs[cabin]?.shove ?? false;
        shift.drop(cabin, findLane(pawn), isHeavy, step);
      });
      if (!isShiftOver && !isCrewGone) {
        isCrewGone = crew.every((position) =>
          hasFallen(moved[position] as Pawn),
        );
        isShiftOver = !isCrewGone && step >= shiftSteps;
        if (isCrewGone) {
          shift.stopAt(step + foreman.runOutSteps);
        }
      }
      return moved;
    },
    get isOver() {
      return isCrewGone || isShiftOver;
    },
    /** As long as one of them runs, the crew is ahead. */
    rank: () => (isCrewGone ? [leaders, crew] : [crew, leaders]),
  };
}

const cabins: Arena = {
  halfWidth: 100,
  // So that a cabin at the end of its rail is right above the outermost lane.
  halfDepth: halfDepth - foreman.laneWidth / 2 + bodyRadius,
  edge: "WALL",
};

function sizeOf(kind: GoodsKind) {
  if (kind === "FRIDGE") return foreman.fridge;
  if (kind === "CRATE") return foreman.crate;
  // It rolls along the belt, which is the other way around than its size says.
  const { halfWidth, halfDepth, height } = foreman.barrel;
  return { halfWidth: halfDepth, halfDepth: halfWidth, height };
}

/** Above the belt, so many steps after the cabin let go. */
function heightAt(steps: number): number {
  const { dangleSteps, fallSteps, cabinHeight } = foreman;
  const share = Math.min(1, Math.max(0, steps - dangleSteps) / fallSteps);
  return (cabinHeight - hangingLength) * (1 - share ** 2);
}
