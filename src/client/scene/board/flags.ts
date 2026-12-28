import {
  type Group,
  MathUtils,
  Mesh,
  type Object3D,
  type Vector3,
} from "three";
import type { BoardEvent } from "../../../shared/board.ts";
import { type Stage, standingPlaceOn } from "../district-scene.ts";
import type { Cue, Director } from "./director.ts";
import type { Look } from "./looks.ts";
import { buildTurfSign } from "./props.ts";
import { flagDropMs, flagRemovalMs, towerBlowsMs } from "./timing.ts";

/** At the edge of the plate, in front of the elbow of whoever stands there */
const place = { x: -0.68, z: 0.42 };
const dropHeight = 5;
const wobbleMs = 900;
/** Otherwise, nobody would find them on the whole map. */
const sizeOnMap = 1.6;
const growthPerSecond = 2;
/** How long the tower shakes after a blow */
const blowMs = 170;

type Claim = Extract<BoardEvent, { type: "TURF_CLAIMED" | "TURF_TAKEN_OVER" }>;

interface Flag {
  readonly object: Group;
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
}

/** Shows who owns which turf, and what is built on it. */
export class Flags {
  readonly #scene: Stage;
  /** One in every color. All others are copies of them. */
  readonly #patterns: readonly Pattern[];
  /** By the number of the pad. Only turfs that ever belonged to someone. */
  readonly #flags = new Map<number, Flag>();
  #seconds = 0;
  #size = 1;

  constructor(scene: Stage, looks: readonly Look[]) {
    this.#scene = scene;
    this.#patterns = looks.map(({ color }) => {
      const { flag, tower } = buildTurfSign(color);
      const pattern = {
        flag: scene.addProp(flag),
        tower: scene.addProp(tower),
      };
      pattern.flag.visible = pattern.tower.visible = false;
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
    for (const [pad, owner] of director.owners) {
      const flag = this.#flagOn(pad);
      const claim = isCalm ? undefined : findClaim(director, pad);
      const ageMs = claim ? director.ageOf(claim) : Infinity;
      const previous =
        claim?.event.type === "TURF_TAKEN_OVER" && ageMs < flagRemovalMs
          ? claim.event.previousOwner
          : undefined;
      const hasTower = director.towers.has(pad);
      if (flag.owner !== (previous ?? owner) || flag.hasTower !== hasTower) {
        flag.owner = previous ?? owner;
        flag.hasTower = hasTower;
        this.#paint(flag, flag.owner);
        hasChanged = true;
      }
      if (previous === undefined) {
        const isTakenOver = claim?.event.type === "TURF_TAKEN_OVER";
        plant(flag, ageMs - (isTakenOver ? flagRemovalMs : 0));
        // Nobody would trust a tower that turns with the wind.
        flag.object.rotation.y = isCalm || hasTower ? 0 : this.#windOn(flag);
        const building = isCalm ? undefined : findBuilding(director, pad);
        if (building) hammer(flag, director.ageOf(building));
      } else {
        remove(flag, ageMs / flagRemovalMs);
      }
      flag.object.scale.multiplyScalar(this.#size);
      hasChanged ||= !isCalm;
    }
    for (const [pad, { object }] of this.#flags) {
      if (object.visible && !director.owners.has(pad)) {
        object.visible = false;
        hasChanged = true;
      } else {
        object.visible = director.owners.has(pad);
      }
    }
    return hasChanged;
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
    const flag = {
      object,
      ground,
      gust: (pad % 7) / 7,
      owner: undefined,
      hasTower: false,
    };
    this.#flags.set(pad, flag);
    return flag;
  }

  /** With or without a tower, only the shapes and the colors differ. */
  #paint({ object, hasTower }: Flag, owner: number): void {
    const pattern = this.#patterns[owner]?.[hasTower ? "tower" : "flag"];
    object.children.forEach((child, index) => {
      const source = pattern?.children[index];
      if (isMesh(child) && isMesh(source)) child.geometry = source.geometry;
    });
  }

  #windOn({ gust }: Flag): number {
    return 0.16 * Math.sin(this.#seconds * 1.7 + gust * Math.PI * 2);
  }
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

function findClaim(director: Director, pad: number): Cue<Claim> | undefined {
  for (const cue of director.running) {
    if (isClaimOf(cue, pad)) return cue;
  }
  return undefined;
}

function findBuilding(director: Director, pad: number): Cue | undefined {
  return director.running.find(
    ({ event }) => event.type === "TURF_EXTENDED" && event.pad === pad,
  );
}

function isClaimOf(cue: Cue, pad: number): cue is Cue<Claim> {
  const { event } = cue;
  const isClaim =
    event.type === "TURF_CLAIMED" || event.type === "TURF_TAKEN_OVER";
  return isClaim && event.pad === pad;
}
