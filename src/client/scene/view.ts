import {
  MathUtils,
  Matrix4,
  PerspectiveCamera,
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

/** How far a player may turn the camera, as angles. */
export const turnLimits = {
  sideways: { least: -0.6, most: 0.6 },
  upwards: { least: -0.3, most: 0.24 },
} as const;

/** Closer than this to its goal, the camera stands still. */
const restDistance = 0.0002;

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
function targetNear(position: Vector3): Vector3 {
  // Close to the edge of the map, the camera stops, so that nobody sees that
  // the world ends there.
  return new Vector3(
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
    overview: 1,
    sideways: 0,
    upwards: 0,
  };
  /** From 0, close to the figures, to 1, the whole map. */
  #overview = 1;
  #sideways = 0;
  #upwards = 0;
  readonly #shown = new Matrix4();

  constructor() {
    // The sky is drawn for exactly this view, see `Backdrop`.
    this.camera.position.copy(drawnPosition);
    this.camera.lookAt(drawnTarget);
    this.camera.updateMatrixWorld();
  }

  /** Shows what happens at this position. Call it again when that moves. */
  focusOn(position: Vector3): void {
    this.#goal.focus.copy(position);
    this.#goal.overview = 0;
  }

  /** Shows the whole map. */
  showOverview(): void {
    this.#goal.overview = 1;
    this.turn(0, 0);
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
    this.#overview = approach(this.#overview, goal.overview, 3.2, seconds);
    this.#sideways = approach(this.#sideways, goal.sideways, 9, seconds);
    this.#upwards = approach(this.#upwards, goal.upwards, 9, seconds);
    const target = targetNear(goal.focus).lerp(overviewTarget, this.#overview);
    for (const axis of ["x", "y", "z"] as const) {
      this.#target[axis] = approach(
        this.#target[axis],
        target[axis],
        5,
        seconds,
      );
    }
    const arm = this.#drawnArm.clone();
    arm.radius *= this.#distance;
    arm.phi = MathUtils.clamp(
      arm.phi - 0.27 * this.#overview + this.#upwards,
      0.45,
      1.42,
    );
    arm.theta += this.#sideways;
    this.camera.position.setFromSpherical(arm).add(this.#target);
    this.camera.lookAt(this.#target);
    this.camera.updateMatrixWorld();

    const hasMoved = !this.camera.matrixWorld.equals(this.#shown);
    this.#shown.copy(this.camera.matrixWorld);
    return hasMoved;
  }

  /** How far away the camera is, compared to the drawn view. */
  get #distance(): number {
    return 1 + 1.68 * this.#overview;
  }

  /** Adjusts to the format of the picture, given as width / height. */
  setAspect(aspect: number): void {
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
      extent: (14.5 + 23 * this.#overview) * stretch,
      lineScale: this.#distance ** -0.55,
    };
  }

  /** Lowers the horizon, because from above it would leave the picture. */
  get skyDrop(): number {
    return 52 * this.#overview;
  }

  /**
   * Where a position appears, for labels in HTML: from 0 at the left and top
   * to 1 at the right and bottom. Something behind the camera has no place.
   */
  project(position: Vector3): { x: number; y: number } | undefined {
    const place = position.clone().project(this.camera);
    if (place.z > 1) return undefined;
    return { x: (place.x + 1) / 2, y: (1 - place.y) / 2 };
  }
}
