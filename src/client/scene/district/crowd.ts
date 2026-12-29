import {
  type Bone,
  type Group,
  MathUtils,
  Mesh,
  Sphere,
  type Vector3,
} from "three";
import { Pieces } from "../minigame/pieces.ts";
import { type Neighbor, neighbors } from "./crowd-places.ts";
import {
  anglingArm,
  buildArm,
  buildBody,
  lightUp,
  shoulderOf,
} from "./vegetables.ts";

const { clamp, damp } = MathUtils;

/** What the crowd notices of the board. */
export interface Mood {
  /** Where whoever acts stands */
  readonly gaze?: Vector3;
  /** Something terrible happens there, from 1 for right now to 0 for over. */
  readonly fright?: { readonly place: Vector3; readonly strength: number };
  /** Whether the game is over, so that everybody makes noise. */
  readonly isCheering?: boolean;
}

/** Nobody looks further, in meters */
const sight = 13;
const earshot = 11;
/** Whoever has something to do does not turn around for it. */
const widestLook = 1.15;
/** Neighbors get different outlines, see `Baker`. */
const outlinesPerArea = 2;
/** A bit more than half as tall as the gang */
const usualSize = 1.12;
/** In meters per second, with something heavy */
const pace = 0.62;

interface Actor {
  readonly neighbor: Neighbor;
  readonly body: Bone;
  readonly arms: readonly [left: Bone, right: Bone];
  /** Nobody moves in step with the others. */
  readonly rhythm: number;
  /** How far the face is turned away from its job */
  look: number;
}

const watchesNothing = new Set(["SLEEP", "WELD", "WALK"]);

/**
 * Everybody who lives in the district. They do their jobs, and they are curious.
 * Each area is drawn at once, so that a close view leaves out the others.
 */
export class Crowd {
  /** Belongs onto the stage. */
  readonly pieces: readonly Pieces[];
  mood: Mood = {};
  readonly #areas: { pieces: Pieces; bounds: Sphere }[] = [];
  readonly #actors: Actor[] = [];
  readonly #size: number;
  #time = 0;

  /** @param size Compared to how tall they usually are */
  constructor(size = 1) {
    this.#size = usualSize * size;
    for (const residents of Object.values(neighbors)) this.#settle(residents);
    this.pieces = this.#areas.map(({ pieces }) => pieces);
    for (const actor of this.#actors) this.#pose(actor);
  }

  #settle(residents: readonly Neighbor[]): void {
    const pieces = new Pieces();
    for (let outline = 0; outline < outlinesPerArea; outline++) {
      const group = residents.filter(
        (_, index) => index % outlinesPerArea === outline,
      );
      const joints = pieces.addLinked(
        group.flatMap(({ kind, wears = [], tool, load, isLit }) =>
          [
            (part: Group) => buildBody(part, kind, wears, load),
            (part: Group) => buildArm(part, kind),
            (part: Group) => buildArm(part, kind, tool),
          ].map((build) => (part: Group) => {
            build(part);
            if (isLit) lightUp(part);
          }),
        ),
      );
      group.forEach((neighbor, index) => {
        const [body, left, right] = joints.slice(index * 3);
        if (!body || !left || !right) throw new Error("Somebody is missing");
        const [x, y] = shoulderOf(neighbor.kind);
        left.position.set(-x, y, 0.02);
        right.position.set(x, y, 0.02);
        body.add(left, right);
        // Turned to its side first, everything else happens from there.
        body.rotation.order = "YXZ";
        const rhythm = ((this.#actors.length * 2.399) % 6.28) + 0.2;
        const arms = [left, right] as const;
        this.#actors.push({ neighbor, body, arms, rhythm, look: 0 });
      });
    }
    this.#areas.push({ pieces, bounds: findBounds(residents) });
  }

  /** Where the neighbors of these pieces are, in the middle of all of them. */
  placeOf(pieces: Pieces): Vector3 | undefined {
    return this.#areas.find((area) => area.pieces === pieces)?.bounds.center;
  }

  /** Has to be called once everything is baked. */
  limitToAreas(): void {
    for (const { pieces, bounds } of this.#areas) {
      pieces.object.traverse((part) => {
        if (!(part instanceof Mesh)) return;
        part.frustumCulled = true;
        // Otherwise, three.js would measure every point in its first pose.
        Object.assign(part, { boundingSphere: bounds });
      });
    }
  }

  advance(seconds: number): void {
    this.#time += seconds;
    const { gaze } = this.mood;
    for (const actor of this.#actors) {
      actor.look = damp(actor.look, findLook(actor, gaze), 3.5, seconds);
      this.#pose(actor);
    }
  }

  /** Who stands where at the moment, for the tests. */
  get residents(): readonly { neighbor: Neighbor; place: Vector3 }[] {
    return this.#actors.map(({ neighbor, body }) => ({
      neighbor,
      place: body.position,
    }));
  }

  #pose(actor: Actor): void {
    work(actor, this.#time, this.#size);
    if (actor.neighbor.job === "SLEEP") return;
    const { isCheering, fright } = this.mood;
    if (isCheering) jump(actor, this.#time, 0.6);
    if (!fright) return;
    const distance = fright.place.distanceTo(actor.body.position);
    if (distance < earshot) jump(actor, this.#time, fright.strength);
  }
}

function findBounds(residents: readonly Neighbor[]): Sphere {
  const [first] = residents;
  if (!first) throw new Error("Nobody lives here");
  const places = residents.flatMap(({ at, to }) => (to ? [at, to] : [at]));
  const bounds = new Sphere();
  for (const axis of [0, 1, 2] as const) {
    const all = places.map((place) => place[axis]);
    const middle = (Math.min(...all) + Math.max(...all)) / 2;
    bounds.center.setComponent(axis, middle);
  }
  for (const [x, y, z] of places) {
    const { center } = bounds;
    const reach = Math.hypot(x - center.x, y - center.y, z - center.z);
    // The longest thing anybody holds is a fishing rod.
    bounds.radius = Math.max(bounds.radius, reach + 2.6);
  }
  return bounds;
}

function findLook({ neighbor, body }: Actor, gaze?: Vector3): number {
  if (!gaze || watchesNothing.has(neighbor.job)) return 0;
  const [x, z] = [gaze.x - body.position.x, gaze.z - body.position.z];
  if (Math.hypot(x, z) > sight) return 0;
  const wanted = Math.atan2(x, z) - neighbor.turn;
  const shortest = Math.atan2(Math.sin(wanted), Math.cos(wanted));
  return clamp(shortest, -widestLook, widestLook);
}

/** Off the ground with both arms up */
function jump(actor: Actor, time: number, strength: number): void {
  const { body, arms, rhythm, neighbor } = actor;
  const beat = Math.abs(Math.sin(time * 6.5 + rhythm));
  body.position.y += strength * beat * 0.4;
  body.rotation.z += strength * 0.12 * Math.sin(time * 6.5 + rhythm);
  // Nobody lets go of a load, and a rod in the air would hide the pads.
  if (neighbor.load || neighbor.tool === "ROD") return;
  for (const [index, arm] of arms.entries()) {
    const side = index ? 1 : -1;
    const up = clamp(strength * 2, 0, 1);
    arm.rotation.x = MathUtils.lerp(arm.rotation.x, -2.7, up);
    arm.rotation.z = MathUtils.lerp(arm.rotation.z, side * 0.5, up);
  }
}

/** Puts somebody where the job has them at that time. */
function work(actor: Actor, time: number, size: number): void {
  const { neighbor, body, arms, rhythm, look } = actor;
  const [left, right] = arms;
  const { at, turn, job, load } = neighbor;
  const wave = Math.sin(time * 1.7 + rhythm);
  body.position.set(at[0], at[1], at[2]);
  body.rotation.set(0, turn + look, 0.035 * wave);
  const breath = 1 + 0.02 * Math.sin(time * 2.3 + rhythm);
  body.scale.set(size, size * breath, size);
  left.rotation.set(0.1 * wave, 0, -0.32);
  right.rotation.set(-0.1 * wave, 0, 0.32);
  if (load) for (const arm of arms) arm.rotation.set(-1.35, 0, 0);
  // Now and then, somebody has something to say.
  const talk = Math.max(0, Math.sin(time * 0.6 + rhythm * 3));
  switch (job) {
    case "STAND":
      return;
    case "TALK":
      left.rotation.x = -talk * (1.2 + 0.4 * Math.sin(time * 7));
      right.rotation.x = -0.5 - 0.15 * wave;
      return;
    case "SELL":
      left.rotation.set(-talk * (2.2 + 0.3 * Math.sin(time * 9)), 0, -0.4);
      right.rotation.x = -1.2 - 0.5 * Math.max(0, Math.sin(time * 4 + rhythm));
      return;
    case "HAMMER": {
      const blow = (time * 0.9 + rhythm) % 1;
      const lift = blow < 0.7 ? blow / 0.7 : 1 - (blow - 0.7) / 0.1;
      right.rotation.set(-0.8 - 1.5 * clamp(lift, 0, 1), 0, 0.1);
      left.rotation.x = -0.7;
      body.rotation.x = 0.16 - 0.1 * clamp(lift, 0, 1);
      return;
    }
    case "WELD":
      body.rotation.x = 0.2 + 0.01 * Math.sin(time * 31);
      right.rotation.set(-1.05 + 0.03 * Math.sin(time * 23), 0, -0.2);
      left.rotation.set(-0.9, 0, 0.2);
      return;
    case "DIG":
      body.rotation.x = 0.2 + 0.12 * wave;
      right.rotation.set(-0.85 + 0.4 * wave, 0, -0.15);
      left.rotation.set(-0.95 + 0.4 * wave, 0, 0.25);
      return;
    case "STIR":
      right.rotation.set(-0.95 + 0.14 * Math.cos(time * 3), 0, 0.14);
      right.rotation.z += 0.2 * Math.sin(time * 3);
      left.rotation.x = -0.6;
      return;
    case "EAT":
      right.rotation.set(-0.9 - 1.1 * talk, 0, -0.2);
      return;
    case "PLAY": {
      const slap = Math.max(0, Math.sin(time * 1.1 + rhythm * 3)) ** 12;
      right.rotation.set(-1.3 - 0.8 * slap, 0, -0.1);
      left.rotation.set(-1.1, 0, 0.2);
      return;
    }
    case "ANGLE":
      body.rotation.x = -0.06;
      right.rotation.set(anglingArm + 0.04 * wave, 0, 0);
      left.rotation.set(-0.7, 0, 0.35);
      return;
    case "GUARD":
      body.rotation.y += 0.4 * Math.sin(time * 0.5 + rhythm) * (look ? 0.2 : 1);
      right.rotation.set(-1.45, 0, 0.35);
      return;
    case "SLEEP": {
      // On the back, with the feet to the right
      body.position.y += 0.3;
      body.rotation.set(0, turn, Math.PI / 2 - 0.12);
      body.scale.setScalar(size * (1 + 0.035 * Math.sin(time * 1.3 + rhythm)));
      left.rotation.set(-0.5, 0, 0.5);
      return;
    }
    case "WALK":
      walk(actor, time);
  }
}

/** There and back, with a break on both ends */
function walk({ neighbor, body, rhythm }: Actor, time: number): void {
  const { at, to = at } = neighbor;
  const distance = Math.hypot(to[0] - at[0], to[2] - at[2]);
  const way = distance / pace;
  const rest = 1.6;
  const moment = (time + rhythm) % (2 * (way + rest));
  const isBack = moment > way + rest;
  const share = Math.min(1, (moment % (way + rest)) / way);
  const place = isBack ? 1 - share : share;
  body.position.x = at[0] + (to[0] - at[0]) * place;
  body.position.z = at[2] + (to[2] - at[2]) * place;
  const heading = Math.atan2(to[0] - at[0], to[2] - at[2]);
  // Turns during the break
  const turning = clamp(((moment % (way + rest)) - way) / rest, 0, 1);
  body.rotation.y = heading + Math.PI * ((isBack ? 1 : 0) + turning);
  if (share >= 1) return;
  const step = time * 7 + rhythm;
  body.position.y += 0.05 * Math.abs(Math.sin(step));
  body.rotation.z = 0.11 * Math.sin(step);
}
