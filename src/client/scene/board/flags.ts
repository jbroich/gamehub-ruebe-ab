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
import { buildFlag } from "./props.ts";

/** At the edge of the plate, in front of the elbow of whoever stands there */
const place = { x: -0.52, z: 0.4 };
const dropHeight = 5;
const dropMs = 260;
/** A flag that has to go flies away before the next one lands. */
const removalMs = 420;
const wobbleMs = 900;

type Claim = Extract<BoardEvent, { type: "TURF_CLAIMED" | "TURF_TAKEN_OVER" }>;

interface Flag {
  readonly object: Group;
  /** Where its pole belongs */
  readonly ground: Vector3;
  /** From 0 to 1, so that they do not all fly alike. */
  readonly gust: number;
  owner: number | undefined;
}

/** Shows who owns which turf. */
export class Flags {
  readonly #scene: Stage;
  /** One in every color. All others are copies of them. */
  readonly #patterns: readonly Group[];
  /** By the number of the pad. Only turfs that ever belonged to someone. */
  readonly #flags = new Map<number, Flag>();
  #seconds = 0;

  constructor(scene: Stage, looks: readonly Look[]) {
    this.#scene = scene;
    this.#patterns = looks.map(({ color }) => {
      const pattern = scene.addProp(buildFlag(color));
      pattern.visible = false;
      return pattern;
    });
  }

  advance(director: Director, seconds: number, isCalm: boolean): boolean {
    this.#seconds += seconds;
    let hasChanged = false;
    for (const [pad, owner] of director.owners) {
      const flag = this.#flagOn(pad);
      const claim = isCalm ? undefined : findClaim(director, pad);
      const ageMs = claim ? director.ageOf(claim) : Infinity;
      const previous =
        claim?.event.type === "TURF_TAKEN_OVER" && ageMs < removalMs
          ? claim.event.previousOwner
          : undefined;
      if (flag.owner !== (previous ?? owner)) {
        flag.owner = previous ?? owner;
        this.#paint(flag.object, flag.owner);
        hasChanged = true;
      }
      if (previous === undefined) {
        const isTakenOver = claim?.event.type === "TURF_TAKEN_OVER";
        plant(flag, ageMs - (isTakenOver ? removalMs : 0));
        flag.object.rotation.y = isCalm ? 0 : this.#windOn(flag);
      } else {
        remove(flag, ageMs / removalMs);
      }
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
    const object = this.#scene.addCopy(pattern);
    const ground = standingPlaceOn(pad);
    ground.x += place.x;
    ground.z += place.z;
    object.position.copy(ground);
    const flag = { object, ground, gust: (pad % 7) / 7, owner: undefined };
    this.#flags.set(pad, flag);
    return flag;
  }

  /** All flags have the same parts, only their colors differ. */
  #paint(object: Group, owner: number): void {
    const pattern = this.#patterns[owner];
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
  const fall = MathUtils.clamp(ageMs / dropMs, 0, 1);
  object.position.copy(ground);
  object.position.y += dropHeight * (1 - fall * fall);
  const shaking = MathUtils.clamp(1 - (ageMs - dropMs) / wobbleMs, 0, 1);
  object.rotation.x = 0;
  // Flags that have always been there have no age that could be calculated with.
  const isShaking = shaking > 0 && shaking < 1;
  object.rotation.z = isShaking
    ? 0.3 * shaking * shaking * Math.sin(ageMs / 45)
    : 0;
  object.scale.setScalar(1);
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

function isClaimOf(cue: Cue, pad: number): cue is Cue<Claim> {
  const { event } = cue;
  const isClaim =
    event.type === "TURF_CLAIMED" || event.type === "TURF_TAKEN_OVER";
  return isClaim && event.pad === pad;
}
