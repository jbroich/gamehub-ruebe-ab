import {
  MathUtils,
  Matrix4,
  PerspectiveCamera,
  Quaternion,
  Spherical,
  Vector3,
} from "three";
import type { Framing } from "./ink/ink-renderer.ts";

/** The look was drawn for this format, see `mockups/images`. */
const drawnAspect = 16 / 9;
const drawnFieldOfView = 27.5;
/** Narrower windows cut off the sides, or everything would become tiny. */
const narrowestAspect = 4 / 3;

const drawnPosition = new Vector3(0, 11.6, 23.6);
const drawnTarget = new Vector3(0, 1.3, 0.15);
const overviewTarget = new Vector3(0.3, 0, 4.4);
/** The pads reach this far from the middle of the map to both sides. */
const mapReach = 27;
/** How much further than close up the camera is away to show the whole map. */
const overviewDistance = 1.68;

/**
 * A single figure fills most of the picture, seen from a bit lower than usual.
 * The distances are compared to the drawn view.
 */
const closeUp = { share: 0.66, nearest: 0.26, farthest: 0.6, upwards: 0.1 };
/** How quickly the camera comes closer, and how quickly it leaves again */
const closeUpPace = 6;

/**
 * From one place to another far away: straight there in a gentle arc, never over
 * the middle of the map. The height is a share of the way up to the whole map.
 */
const flight = {
  leastSeconds: 0.6,
  secondsPerMeter: 0.012,
  /** By then, the flag of a first turf falls. */
  mostSeconds: 1,
  heightPerMeter: 0.011,
  mostHeight: 0.42,
};

interface Flight {
  readonly from: Vector3;
  readonly seconds: number;
  readonly height: number;
  age: number;
}

/** How far a player may turn the camera, as angles. */
export const turnLimits = {
  sideways: { least: -0.6, most: 0.6 },
  upwards: { least: -0.3, most: 0.24 },
} as const;

/** Closer than this to its goal, the camera stands still. */
const restDistance = 0.0002;
const shakeSeconds = 0.45;

/** What stays visible of the ground in front of the feet, as a share. */
const leastGround = 0.05;
/** The picture moves up at most this much, or nothing would be above it. */
const highestLift = 0.4;

/** How much of the picture something else covers, as shares of its size. */
export interface Cover {
  readonly left: number;
  readonly bottom: number;
  readonly top: number;
}

/** Goes a part of the way that does not depend on the frame rate. */
function approach(
  value: number,
  goal: number,
  pace: number,
  seconds: number,
): number {
  const next = MathUtils.damp(value, goal, pace, seconds);
  return Math.abs(goal - next) < restDistance ? goal : next;
}

/** Where the camera looks when `position` is important. */
function lookNear(target: Vector3, position: Vector3): Vector3 {
  // Close to the edge of the map, the camera stops, so that nobody sees that
  // the world ends there.
  return target.set(
    MathUtils.clamp(position.x + 0.35, -20, 21),
    1.3 + Math.max(0, position.y - 0.2) * 0.4,
    MathUtils.clamp(position.z - 4.4, 0.15, 13.4),
  );
}

/**
 * The camera of the board. It follows what is important or shows the whole map,
 * and it glides from one to the other.
 */
export class View {
  readonly camera = new PerspectiveCamera(
    drawnFieldOfView,
    drawnAspect,
    0.5,
    260,
  );
  readonly #drawnArm = new Spherical().setFromVector3(
    drawnPosition.clone().sub(drawnTarget),
  );
  readonly #target = overviewTarget.clone();
  readonly #goal = {
    focus: new Vector3(),
    foreground: 0,
    overview: 1,
    closeness: 0,
    sideways: 0,
    upwards: 0,
  };
  /** From 0, close to the figures, to 1, the whole map. */
  #overview = 1;
  #sideways = 0;
  #upwards = 0;
  /** How far the picture is moved up, as a share of its height. */
  #lift = 0;
  /** The same to the right, as a share of its width. */
  #shift = 0;
  #cover: Cover = { left: 0, bottom: 0, top: 0 };
  #isCut = false;
  #flight: Flight | undefined;
  /** How high it is on its way, on top of `#overview` */
  #arc = 0;
  /** From 0, as usual, to 1, right in front of somebody. */
  #closeness = 0;
  /** Of whoever is seen close up */
  #closeHeight = 0;
  #shakeStrength = 0;
  #shakeAge = shakeSeconds;
  readonly #shown = new Matrix4();
  readonly #shownOffset = { lift: 0, shift: 0 };
  /** Reused, because the camera moves with every frame. */
  readonly #arm = new Spherical();
  readonly #offset = new Vector3();
  readonly #wanted = new Vector3();
  readonly #center = new Vector3();
  readonly #turnBack = new Quaternion();
  readonly #inFront = new Vector3();
  readonly #projected = new Vector3();

  constructor() {
    // The sky is drawn for exactly this view, see `Backdrop`.
    this.camera.position.copy(drawnPosition);
    this.camera.lookAt(drawnTarget);
    this.camera.updateMatrixWorld();
  }

  /**
   * Shows what happens at this position. Call it again when that moves.
   * @param foreground How many meters in front of it also have to be visible.
   */
  focusOn(position: Vector3, foreground = 0): void {
    this.#goal.closeness = 0;
    this.#goal.focus.copy(position);
    this.#goal.foreground = foreground;
    this.#goal.overview = 0;
  }

  /**
   * Comes right in front of somebody.
   * @param position Where the feet are
   * @param height Of the figure
   */
  showCloseUp(position: Vector3, height: number): void {
    this.#goal.closeness = 1;
    this.#closeHeight = height;
    this.#goal.focus.copy(position);
    this.#goal.foreground = 0;
    this.#goal.overview = 0;
  }

  /** Call it before `focusOn` a place that is too far away to glide there. */
  flyTo(position: Vector3): void {
    const from = this.#target.clone();
    const distance = from.distanceTo(lookNear(this.#wanted, position));
    this.#flight = {
      from,
      seconds: Math.min(
        flight.mostSeconds,
        flight.leastSeconds + distance * flight.secondsPerMeter,
      ),
      height: Math.min(flight.mostHeight, distance * flight.heightPerMeter),
      age: 0,
    };
  }

  /** Shows the whole map. */
  showOverview(): void {
    this.#flight = undefined;
    this.#goal.closeness = 0;
    this.#goal.overview = 1;
    this.turn(0, 0);
  }

  /** Is at its goal with the next step, instead of gliding there. */
  cut(): void {
    this.#isCut = true;
    this.#flight = undefined;
  }

  /** From 0, close to the figures, to 1, the whole map. */
  get overview(): number {
    return this.#altitude;
  }

  /** Moves whatever is important out from behind something that covers it. */
  keepClear(cover: Cover): void {
    this.#cover = cover;
  }

  /** `strength` is about how many meters the picture jumps. */
  shake(strength: number): void {
    this.#shakeStrength = strength;
    this.#shakeAge = 0;
  }

  /** Turns the camera further, compared to where it is going. */
  turnBy(sideways: number, upwards: number): void {
    this.turn(this.#goal.sideways + sideways, this.#goal.upwards + upwards);
  }

  /** Looks around from the usual angle, within the limits. */
  turn(sideways: number, upwards: number): void {
    const { clamp } = MathUtils;
    this.#goal.sideways = clamp(
      sideways,
      turnLimits.sideways.least,
      turnLimits.sideways.most,
    );
    this.#goal.upwards = clamp(
      upwards,
      turnLimits.upwards.least,
      turnLimits.upwards.most,
    );
  }

  /**
   * Moves on. Without `seconds`, the camera is at its goal immediately.
   * @returns whether the picture is different than before.
   */
  advance(seconds = Infinity): boolean {
    const goal = this.#goal;
    const passed = this.#isCut ? Infinity : seconds;
    this.#isCut = false;
    this.#overview = approach(this.#overview, goal.overview, 3.2, passed);
    this.#closeness = approach(
      this.#closeness,
      goal.closeness,
      closeUpPace,
      passed,
    );
    this.#sideways = approach(this.#sideways, goal.sideways, 9, passed);
    this.#upwards = approach(this.#upwards, goal.upwards, 9, passed);
    const wanted = lookNear(this.#wanted, goal.focus);
    this.#center.copy(overviewTarget);
    this.#center.x += this.#overviewShift;
    wanted.lerp(this.#center, this.#overview);
    if (goal.closeness > 0) {
      wanted.copy(goal.focus);
      wanted.y += this.#closeHeight / 2;
    }
    this.#arc = 0;
    if (this.#flight) this.#fly(this.#flight, wanted, passed);
    else
      for (const axis of ["x", "y", "z"] as const) {
        this.#target[axis] = approach(
          this.#target[axis],
          wanted[axis],
          5,
          passed,
        );
      }
    const arm = this.#arm.copy(this.#drawnArm);
    arm.radius *= this.#distance;
    arm.phi = MathUtils.clamp(
      arm.phi -
        0.27 * this.#altitude +
        MathUtils.lerp(this.#upwards, closeUp.upwards, this.#closeness),
      0.45,
      1.42,
    );
    // Whoever cannot see the whole map at once moves along it instead.
    const turn = this.#hiddenReach > 0 ? 1 - this.#overview : 1;
    arm.theta += this.#sideways * turn * (1 - this.#closeness);
    const offset = this.#offset.setFromSpherical(arm);
    this.camera.position.copy(offset).add(this.#target);
    this.camera.lookAt(this.#target);
    this.#shakeAge += passed;
    const left = Math.max(0, 1 - this.#shakeAge / shakeSeconds);
    if (left > 0) {
      const strength = this.#shakeStrength * left ** 2;
      this.camera.translateX(strength * Math.sin(this.#shakeAge * 71));
      this.camera.translateY(strength * Math.sin(this.#shakeAge * 93));
    }
    this.camera.updateMatrixWorld();
    const isMovedAside = this.#movePicture(passed);

    const hasMoved = !this.camera.matrixWorld.equals(this.#shown);
    this.#shown.copy(this.camera.matrixWorld);
    return hasMoved || isMovedAside;
  }

  /** How much of the map is outside of the picture, to each side. */
  get #hiddenReach(): number {
    const { fov, aspect } = this.camera;
    const slope = Math.tan(MathUtils.degToRad(fov / 2)) * aspect;
    const distance = this.#drawnArm.radius * (1 + overviewDistance);
    return Math.max(0, mapReach - slope * distance);
  }

  /** On a narrow screen, the overview starts at what is important. */
  get #overviewShift(): number {
    const reach = this.#hiddenReach;
    const { focus, sideways } = this.#goal;
    const moved = (sideways / turnLimits.sideways.most) * reach * 2;
    return MathUtils.clamp(focus.x + moved, -reach, reach);
  }

  /**
   * Moves the picture like the lens of a camera, which does not change how the
   * things look. Depends on where the camera is going, not on where it is, or
   * the picture would sway on the way.
   * @returns whether the picture is somewhere else than before.
   */
  #movePicture(seconds: number): boolean {
    const { camera } = this;
    const place = lookNear(this.#wanted, this.#goal.focus)
      .negate()
      .add(this.#goal.focus)
      .add(this.#inFront.set(0, 0, this.#goal.foreground))
      .sub(this.#offset)
      .applyQuaternion(this.#turnBack.copy(camera.quaternion).invert());
    const slope = Math.tan(MathUtils.degToRad(camera.fov / 2));
    const feet = (1 + place.y / place.z / slope) / 2;
    const missing = feet + leastGround + this.#cover.bottom - 1;
    const { top, bottom } = this.#cover;
    // Close up, the figure is in the middle of whatever is free.
    const lift =
      this.#goal.closeness > 0
        ? (bottom - top) / 2
        : MathUtils.clamp(missing, 0, highestLift) * (1 - this.#goal.overview);
    this.#lift = approach(this.#lift, lift, 5, seconds);
    this.#shift = approach(this.#shift, this.#cover.left / 2, 5, seconds);
    const shown = this.#shownOffset;
    if (this.#lift === shown.lift && this.#shift === shown.shift) return false;
    shown.lift = this.#lift;
    shown.shift = this.#shift;
    // Three.js takes the aspect of the camera from the first two numbers.
    const { aspect } = camera;
    const left = -this.#shift * aspect;
    camera.setViewOffset(aspect, 1, left, this.#lift, aspect, 1);
    return true;
  }

  /** Starts and lands softly. */
  #fly(way: Flight, goal: Vector3, seconds: number): void {
    way.age += seconds;
    const progress = Math.min(1, way.age / way.seconds);
    const share = MathUtils.smootherstep(progress, 0, 1);
    this.#target.lerpVectors(way.from, goal, share);
    this.#arc = way.height * 4 * share * (1 - share);
    if (progress === 1) this.#flight = undefined;
  }

  /** From 0, close to the figures, to 1, from where the whole map is seen. */
  get #altitude(): number {
    return Math.min(1, this.#overview + this.#arc);
  }

  /** How far away the camera is, compared to the drawn view. */
  get #distance(): number {
    const usual = 1 + overviewDistance * this.#altitude;
    if (this.#closeness === 0) return usual;
    const { top, bottom } = this.#cover;
    const share = closeUp.share * (1 - top - bottom);
    const slope = Math.tan(MathUtils.degToRad(this.camera.fov / 2));
    const near = MathUtils.clamp(
      this.#closeHeight / (2 * slope * share * this.#drawnArm.radius),
      closeUp.nearest,
      closeUp.farthest,
    );
    return MathUtils.lerp(usual, near, this.#closeness);
  }

  /** Adjusts to the format of the picture, given as width / height. */
  setAspect(aspect: number): void {
    this.camera.clearViewOffset();
    this.#shownOffset.lift = this.#shownOffset.shift = 0;
    this.camera.aspect = aspect;
    const drawnSlope = Math.tan(MathUtils.degToRad(drawnFieldOfView / 2));
    this.camera.fov =
      MathUtils.radToDeg(Math.atan(drawnSlope * this.#verticalStretch)) * 2;
    this.camera.updateProjectionMatrix();
  }

  /** How much more than drawn is visible from top to bottom. */
  get #verticalStretch(): number {
    const aspect = Math.max(this.camera.aspect, narrowestAspect);
    return Math.max(1, drawnAspect / aspect);
  }

  /**
   * The height the picture would have if it showed as much as it was drawn for.
   * Lines depend on it, so that they always fit the size of the things.
   */
  lineHeightAt(pictureHeight: number): number {
    return pictureHeight / this.#verticalStretch;
  }

  /** What the light has to cover, and how thick the lines are. */
  get framing(): Framing {
    const stretch = Math.max(
      this.#verticalStretch,
      this.camera.aspect / drawnAspect,
    );
    return {
      center: this.#target,
      extent: (14.5 + 23 * this.#altitude) * stretch,
      lineScale: this.#distance ** -0.55,
    };
  }

  /**
   * Keeps the evening above the roofs, because from above it would leave the
   * picture, and from below only the night above it would be left.
   */
  get skyDrop(): number {
    return 45 * this.#altitude - 135 * this.#upwards;
  }

  /**
   * Where a position appears, for labels in HTML: from 0 at the left and top
   * to 1 at the right and bottom. Something behind the camera has no place.
   */
  project(position: Vector3): { x: number; y: number } | undefined {
    const place = this.#projected.copy(position).project(this.camera);
    if (place.z > 1) return undefined;
    return { x: (place.x + 1) / 2, y: (1 - place.y) / 2 };
  }
}
