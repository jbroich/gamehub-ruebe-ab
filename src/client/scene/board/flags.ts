import {
  type Group,
  MathUtils,
  Mesh,
  type Object3D,
  type Vector3,
} from "three";
import type { BoardEvent } from "../../../shared/board.ts";
import { district as pads } from "../../../shared/map.ts";
import { groundBelow, type Stage, standingPlaceOn } from "../district-scene.ts";
import { toneOfProps } from "../district/emphasis.ts";
import type { Cue, Director } from "./director.ts";
import type { Look } from "./looks.ts";
import { buildTurfSign } from "./props.ts";
import {
  flagDropMs,
  flagRemovalMs,
  grabMs,
  towerBlowsMs,
  tradeGivenMs,
  tradeTakenMs,
  turfDealtMs,
} from "./timing.ts";

/** At the edge of the plate, behind the elbow of whoever stands there */
const place = { x: -0.86, z: -0.42 };
const dropHeight = 5;
const wobbleMs = 900;
/** Otherwise, nobody would find them on the whole map. */
const sizeOnMap = 1.6;
const growthPerSecond = 2;
/** How long the tower shakes after a blow */
const blowMs = 170;
const spreadMs = 260;

/** Until the flag moves */
const claimDelays = {
  TURF_CLAIMED: 0,
  TURF_TAKEN_OVER: grabMs,
  TURF_DEALT: turfDealtMs,
};

/** How a flag gets onto a pad. */
interface Claim {
  /** Counted from the moment in which the flag moves, so it may be negative. */
  readonly ageMs: number;
  /** Whose flag has to go first. */
  readonly previousOwner?: number;
}

interface Flag {
  readonly object: Group;
  readonly plate: Group;
  /** Where its pole belongs */
  readonly ground: Vector3;
  /** From 0 to 1, so that they do not all fly alike. */
  readonly gust: number;
  owner: number | undefined;
  hasTower: boolean;
}

/** The patterns in the color of a figure. All of them have the same parts. */
interface Pattern {
  readonly flag: Group;
  readonly tower: Group;
  readonly plate: Group;
}

/** Shows who owns which turf, and what is built on it. */
export class Flags {
  readonly #scene: Stage;
  readonly #you: number;
  /** One in every color. All others are copies of them. */
  readonly #patterns: readonly Pattern[];
  /** By the number of the pad. Only turfs that ever belonged to someone. */
  readonly #flags = new Map<number, Flag>();
  #seconds = 0;
  #size = 1;

  /** @param you The own figure, whose turfs stand out even more. */
  constructor(scene: Stage, looks: readonly Look[], you: number) {
    this.#you = you;
    this.#scene = scene;
    // The scene may remember who owned them in the game before.
    for (const pad of pads.keys()) scene.showAsFree?.(pad, true);
    this.#patterns = looks.map((look, figure) => {
      const { flag, tower, plate } = buildTurfSign(look, figure === you);
      const pattern = {
        flag: scene.addProp(flag, toneOfProps),
        tower: scene.addProp(tower, toneOfProps),
        plate: scene.addProp(plate, toneOfProps),
      };
      for (const part of Object.values(pattern)) part.visible = false;
      return pattern;
    });
  }

  advance(
    director: Director,
    seconds: number,
    isCalm: boolean,
    isMapShown = false,
  ): boolean {
    this.#seconds += seconds;
    let hasChanged = this.#resize(isMapShown ? sizeOnMap : 1, seconds, isCalm);
    const shown = new Set<number>();
    for (const [pad, owner] of director.owners) {
      const claim = isCalm ? undefined : findClaim(director, pad);
      const { ageMs, previousOwner } = claim ?? { ageMs: Infinity };
      const isTakenOver = previousOwner !== undefined;
      // Nobody owns it yet as long as the camera is on its way.
      if (ageMs < 0 && !isTakenOver) continue;
      shown.add(pad);
      const flag = this.#flagOn(pad);
      const previous = ageMs < flagRemovalMs ? previousOwner : undefined;
      const hasTower = director.towers.has(pad);
      if (flag.owner !== (previous ?? owner) || flag.hasTower !== hasTower) {
        flag.owner = previous ?? owner;
        flag.hasTower = hasTower;
        this.#paint(flag, flag.owner);
        hasChanged = true;
      }
      if (previous === undefined) {
        plant(flag, ageMs - (isTakenOver ? flagRemovalMs : 0));
        // Nobody would trust a tower that turns with the wind.
        flag.object.rotation.y = isCalm || hasTower ? 0 : this.#windOn(flag);
        const building = isCalm ? undefined : findBuilding(director, pad);
        if (building) hammer(flag, director.ageOf(building));
      } else {
        remove(flag, Math.max(0, ageMs) / flagRemovalMs);
      }
      flag.object.scale.multiplyScalar(this.#size);
      this.#spread(flag, ageMs, isCalm);
      hasChanged ||= !isCalm;
    }
    for (const [pad, { object, plate }] of this.#flags) {
      hasChanged ||= object.visible !== shown.has(pad);
      object.visible = shown.has(pad);
      plate.visible = object.visible;
      this.#scene.showAsFree?.(pad, !object.visible);
    }
    return hasChanged;
  }

  /** The color runs out from below the pad as soon as the flag is in it. */
  #spread({ plate, owner }: Flag, ageMs: number, isCalm: boolean): void {
    const age = ageMs - flagDropMs;
    const share = MathUtils.clamp(age / spreadMs, 0, 1);
    const isOwn = owner === this.#you;
    const pulse = isOwn && !isCalm ? 0.035 * Math.sin(this.#seconds * 3.2) : 0;
    const size = 0.7 + 0.3 * share + pulse;
    plate.scale.set(size, 1, size);
  }

  #resize(goal: number, seconds: number, isCalm: boolean): boolean {
    const before = this.#size;
    const step = isCalm ? Infinity : growthPerSecond * seconds;
    this.#size += MathUtils.clamp(goal - before, -step, step);
    return this.#size !== before;
  }

  /** Who owns the flag that stands on this pad. */
  ownerOn(pad: number): number | undefined {
    const flag = this.#flags.get(pad);
    return flag?.object.visible ? flag.owner : undefined;
  }

  #flagOn(pad: number): Flag {
    const known = this.#flags.get(pad);
    if (known) return known;
    const [pattern] = this.#patterns;
    if (!pattern) throw new Error("There is no flag to copy");
    const object = this.#scene.addCopy(pattern.flag);
    const ground = standingPlaceOn(pad);
    ground.x += place.x;
    ground.z += place.z;
    object.position.copy(ground);
    const plate = this.#scene.addCopy(pattern.plate);
    plate.position.copy(groundBelow(pad));
    const flag = {
      object,
      plate,
      ground,
      gust: (pad % 7) / 7,
      owner: undefined,
      hasTower: false,
    };
    this.#flags.set(pad, flag);
    return flag;
  }

  /** With or without a tower, only the shapes and the colors differ. */
  #paint({ object, plate, hasTower }: Flag, owner: number): void {
    const pattern = this.#patterns[owner];
    copyShapes(object, pattern?.[hasTower ? "tower" : "flag"]);
    copyShapes(plate, pattern?.plate);
  }

  #windOn({ gust }: Flag): number {
    return 0.16 * Math.sin(this.#seconds * 1.7 + gust * Math.PI * 2);
  }
}

function copyShapes(target: Group, pattern: Group | undefined): void {
  target.children.forEach((child, index) => {
    const source = pattern?.children[index];
    if (!isMesh(child) || !isMesh(source)) return;
    child.geometry = source.geometry;
    child.material = source.material;
  });
}

/** Falls down from the sky and gets stuck in the pad. */
function plant({ object, ground }: Flag, ageMs: number): void {
  const fall = MathUtils.clamp(ageMs / flagDropMs, 0, 1);
  object.position.copy(ground);
  object.position.y += dropHeight * (1 - fall * fall);
  const shaking = MathUtils.clamp(1 - (ageMs - flagDropMs) / wobbleMs, 0, 1);
  object.rotation.x = 0;
  // Flags that have always been there have no age that could be calculated with.
  const isShaking = shaking > 0 && shaking < 1;
  object.rotation.z = isShaking
    ? 0.3 * shaking * shaking * Math.sin(ageMs / 45)
    : 0;
  object.scale.setScalar(1);
}

/** Grows with every blow, and gives way a bit under each of them. */
function hammer({ object }: Flag, ageMs: number): void {
  const blows = towerBlowsMs.filter((at) => at <= ageMs);
  const sinceBlow = ageMs - (blows.at(-1) ?? 0);
  const height = 0.4 + 0.6 * (blows.length / towerBlowsMs.length);
  const shaking = MathUtils.clamp(1 - sinceBlow / blowMs, 0, 1);
  const squash = 0.22 * shaking * Math.cos((sinceBlow / blowMs) * Math.PI * 2);
  object.scale.set(1 + squash, height * (1 - squash), 1 + squash);
}

function remove({ object, ground }: Flag, progress: number): void {
  object.position.copy(ground);
  object.position.y += progress * 4;
  object.rotation.set(-progress * 2.4, 0, progress * 5);
  object.scale.setScalar(1 - 0.7 * progress);
}

function isMesh(object: Object3D | undefined): object is Mesh {
  return object instanceof Mesh;
}

function findClaim(director: Director, pad: number): Claim | undefined {
  for (const cue of director.running) {
    const claim = describeClaim(cue.event, pad);
    if (!claim) continue;
    const { delayMs, ...others } = claim;
    return { ...others, ageMs: director.ageOf(cue) - delayMs };
  }
  return undefined;
}

/** What an event means for the flag on this pad, if it means anything. */
function describeClaim(
  event: BoardEvent,
  pad: number,
): { delayMs: number; previousOwner?: number } | undefined {
  switch (event.type) {
    case "TURF_DEALT":
    case "TURF_CLAIMED":
      return event.pad === pad
        ? { delayMs: claimDelays[event.type] }
        : undefined;
    case "TURF_TAKEN_OVER": {
      const { previousOwner } = event;
      return event.pad === pad
        ? { delayMs: claimDelays[event.type], previousOwner }
        : undefined;
    }
    case "TURFS_TRADED":
      if (event.taken === pad) {
        return { delayMs: tradeTakenMs, previousOwner: event.other };
      }
      return event.given === pad
        ? { delayMs: tradeGivenMs, previousOwner: event.figure }
        : undefined;
    default:
      return undefined;
  }
}

function findBuilding(director: Director, pad: number): Cue | undefined {
  return director.running.find(
    ({ event }) => event.type === "TURF_EXTENDED" && event.pad === pad,
  );
}
