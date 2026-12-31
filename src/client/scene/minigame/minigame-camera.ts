import { MathUtils, Matrix4, PerspectiveCamera, Vector3 } from "three";
import type { Position } from "../ink/parts.ts";

/** All scenes are drawn for this format. */
const drawnAspect = 16 / 9;
/** Narrower than any window, the picture would only consist of floor. */
const narrowestAspect = 0.45;
/** Closer than this to its goal, the camera stands still. */
const restDistance = 0.0005;
const shakeSeconds = 0.45;

/** Where the camera stands, and what is in the middle of the picture. */
export interface Shot {
  readonly position: Position;
  readonly target: Position;
  /** How much more it shows than usual, such as 1.1. Speed looks like that. */
  readonly widening?: number;
  /** How far the picture leans to the right, in radians. */
  readonly roll?: number;
}

/**
 * How much more than the usual picture is shown above and below it, as a share
 * of its height, because something on the page covers it. Less than 0 leaves
 * something out. Narrow windows have such room anyway.
 */
export interface ExtraRoom {
  readonly above: number;
  readonly below: number;
}
const noRoom: ExtraRoom = { above: 0, below: 0 };
/** The television is hardly narrower than what it shows. */
const aspectTolerance = 0.05;

/** Where something appears: from 0, left and top, to 1, right and bottom. */
export interface ScreenPlace {
  x: number;
  y: number;
}

/**
 * Goes further away in the same direction, so that a larger field fits into the
 * picture. If the field got wider than deep, less than that is enough.
 */
export function stepBack({ position, target }: Shot, scale: number): Shot {
  const [x, y, z] = target;
  return {
    target,
    position: [
      x + (position[0] - x) * scale,
      y + (position[1] - y) * scale,
      z + (position[2] - z) * scale,
    ],
  };
}

/** The camera of a minigame. It glides from one shot to the next one. */
export class MinigameCamera {
  readonly camera: PerspectiveCamera;
  readonly target = new Vector3();
  readonly #drawnSlope: number;
  readonly #position = new Vector3();
  readonly #goal = {
    position: new Vector3(),
    target: new Vector3(),
    widening: 1,
    roll: 0,
  };
  /** What is shown apart from the usual picture. See `ExtraRoom`. */
  room: ExtraRoom = noRoom;
  /** How much higher the picture is than usual, because of the room. */
  #zoom = 1;
  #widening = 1;
  #roll = 0;
  readonly #shown = new Matrix4();
  readonly #projected = new Vector3();
  /** The first shot is not worth a journey. */
  #isPlaced = false;
  #shakeStrength = 0;
  #shakeAge = 0;

  /** @param fieldOfView From top to bottom, in degrees. */
  constructor(fieldOfView: number) {
    this.camera = new PerspectiveCamera(fieldOfView, drawnAspect, 0.5, 120);
    this.#drawnSlope = Math.tan(MathUtils.degToRad(fieldOfView / 2));
  }

  /** Says where the camera has to go. May be called for every frame. */
  show({ position, target, widening = 1, roll = 0 }: Shot): void {
    this.#goal.widening = widening;
    this.#goal.roll = roll;
    this.#goal.position.set(...position);
    this.#goal.target.set(...target);
    if (this.#isPlaced) return;
    this.#isPlaced = true;
    this.#position.copy(this.#goal.position);
    this.target.copy(this.#goal.target);
    this.#roll = roll;
    this.#widen(widening);
  }

  /** `strength` is about how many meters the picture jumps. */
  shake(strength: number): void {
    this.#shakeStrength = strength;
    this.#shakeAge = 0;
  }

  /**
   * Moves on.
   * @param pace How quickly it gets to its shot, as a rate. With Infinity, it is
   * there immediately.
   * @returns whether the picture is different than before.
   */
  advance(seconds: number, pace: number): boolean {
    approach(this.#position, this.#goal.position, pace, seconds);
    approach(this.target, this.#goal.target, pace, seconds);
    this.camera.position.copy(this.#position);
    this.camera.lookAt(this.target);
    const share = shareOf(pace, seconds);
    this.#roll += (this.#goal.roll - this.#roll) * share;
    if (this.#roll !== 0) this.camera.rotateZ(-this.#roll);
    const { widening } = this.#goal;
    const isWidening = Math.abs(widening - this.#widening) > restDistance;
    if (isWidening) {
      this.#widen(this.#widening + (widening - this.#widening) * share);
    }
    this.#shakeAge += seconds;
    const left = Math.max(0, 1 - this.#shakeAge / shakeSeconds);
    if (left > 0) {
      const strength = this.#shakeStrength * left ** 2;
      this.camera.translateX(strength * Math.sin(this.#shakeAge * 71));
      this.camera.translateY(strength * Math.sin(this.#shakeAge * 93));
    }
    this.camera.updateMatrixWorld();
    const hasMoved = isWidening || !this.camera.matrixWorld.equals(this.#shown);
    this.#shown.copy(this.camera.matrixWorld);
    return hasMoved;
  }

  /** Narrow windows show more above and below, because no side may be missing. */
  setAspect(aspect: number): void {
    const { camera } = this;
    const { above, below } = this.room;
    const isWide = aspect > drawnAspect - aspectTolerance;
    this.#zoom = isWide ? 1 + above + below : 1;
    if (isWide && this.room !== noRoom) {
      // Another part of the same picture, without tilting anything in it.
      const width = aspect * this.#zoom;
      const left = (aspect - width) / 2;
      camera.setViewOffset(aspect, 1, left, -above, width, this.#zoom);
    } else {
      camera.clearViewOffset();
      camera.aspect = aspect;
    }
    this.#widen(this.#widening);
  }

  #widen(widening: number): void {
    this.#widening = widening;
    const slope = this.#drawnSlope * this.#verticalStretch * widening;
    this.camera.fov = 2 * MathUtils.radToDeg(Math.atan(slope));
    this.camera.updateProjectionMatrix();
  }

  get #verticalStretch(): number {
    const aspect = Math.max(this.camera.aspect, narrowestAspect);
    return Math.max(1, drawnAspect / aspect);
  }

  /**
   * The height the picture would have if it showed as much as it was drawn for.
   * Lines depend on it, so that they always fit the size of the things.
   */
  lineHeightAt(pictureHeight: number): number {
    return pictureHeight / this.#verticalStretch / this.#zoom;
  }

  /** The same for something outside of the scene, such as a label in HTML. */
  findPlace([x, y, z]: Position): ScreenPlace | undefined {
    const place = { x: 0, y: 0 };
    return this.project(new Vector3(x, y, z), place) ? place : undefined;
  }

  /** Writes into `place`. Returns false for what is behind the camera. */
  project(position: Vector3, place: ScreenPlace): boolean {
    const projected = this.#projected.copy(position).project(this.camera);
    place.x = (projected.x + 1) / 2;
    place.y = (1 - projected.y) / 2;
    return projected.z < 1;
  }
}

function approach(
  value: Vector3,
  goal: Vector3,
  pace: number,
  seconds: number,
): void {
  value.lerp(goal, shareOf(pace, seconds));
  if (value.distanceTo(goal) < restDistance) value.copy(goal);
}

function shareOf(pace: number, seconds: number): number {
  return pace === Infinity ? 1 : 1 - Math.exp(-pace * seconds);
}
