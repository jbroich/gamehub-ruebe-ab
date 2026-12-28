import { MathUtils, Mesh, type PerspectiveCamera, Vector3 } from "three";
import type { Baker } from "../ink/baker.ts";
import type { InkMaterials } from "../ink/ink-materials.ts";
import { seatHeight, soilHeight } from "./build-host.ts";
import { Host, type HostPose } from "./host.ts";

/** How she is to be seen in the picture, as long as she has something to say. */
export interface HostAppearance {
  /** From 0 at the left to 1 at the right, the middle of her sign. */
  readonly x: number;
  /** From 0 at the top to 1 at the bottom, where her sign begins. */
  readonly bottom: number;
  /** Of the whole picture, from her sign to the tips of her hair. */
  readonly height: number;
  readonly pose: HostPose;
  readonly isTalking: boolean;
}

/** So close to the camera, nothing of the district is in front of her. */
const distance = 3;
/** The sign covers the stool, and everything that is not to be seen. */
const visibleHeight = soilHeight + 0.72;
const pace = 11;
const gone = 0.004;

/**
 * Kresse in a corner of the picture. She moves along with the camera, so she is
 * always there, but never in front of what happens on the board.
 */
export class HostCorner {
  readonly host: Host;
  #appearance: HostAppearance | undefined;
  #isWanted = false;
  /** How far she has come in from outside, from 0 to 1. */
  #presence = 0;
  #shown = "";
  readonly #direction = new Vector3();
  readonly #forward = new Vector3();
  readonly #offset = new Vector3();

  constructor(baker: Baker, materials: InkMaterials) {
    this.host = new Host(baker, materials);
    this.host.hideStool();
    const { object } = this.host;
    object.visible = false;
    object.traverse((part) => {
      // She floats high above the streets, where nobody casts a shadow.
      if (part instanceof Mesh) part.castShadow = part.receiveShadow = false;
    });
  }

  /** Without anything, she leaves. */
  show(appearance: HostAppearance | undefined): void {
    // On her way out, she stays where she was.
    if (appearance || this.#presence > gone) {
      this.#isWanted = appearance !== undefined;
      this.#appearance = appearance ?? this.#appearance;
    }
  }

  /**
   * Has to be called after the camera has moved.
   * @returns whether there is something new to draw.
   */
  advance(
    seconds: number,
    isCalm: boolean,
    camera: PerspectiveCamera,
  ): boolean {
    const { object } = this.host;
    const goal = this.#isWanted ? 1 : 0;
    this.#presence = isCalm
      ? goal
      : MathUtils.damp(this.#presence, goal, pace, seconds);
    const wasVisible = object.visible;
    object.visible =
      this.#appearance !== undefined && (goal === 1 || this.#presence > gone);
    if (!this.#appearance || !object.visible) return wasVisible;

    const { pose, isTalking } = this.#appearance;
    this.host.perform(pose, isTalking && goal === 1);
    this.host.advance(seconds, isCalm);
    this.#place(this.#appearance, camera);
    const now = `${pose} ${isTalking}`;
    const isNew = !wasVisible || now !== this.#shown;
    this.#shown = now;
    return isNew || !isCalm;
  }

  #place(
    { x, bottom, height }: HostAppearance,
    camera: PerspectiveCamera,
  ): void {
    const { object } = this.host;
    const isLeft = x < 0.5;
    const outside = isLeft ? -height : 1 + height;
    const shownX = MathUtils.lerp(outside, x, this.#presence);
    // Works for any lens, also for one that is shifted to the side.
    const direction = this.#direction
      .set(shownX * 2 - 1, 1 - bottom * 2, 0.5)
      .unproject(camera)
      .sub(camera.position)
      .normalize();
    camera.getWorldDirection(this.#forward);
    const reach = distance / direction.dot(this.#forward);
    const slope = Math.tan(MathUtils.degToRad(camera.fov / 2));
    const size = (height * 2 * distance * slope) / visibleHeight;
    object.scale.setScalar(size);
    object.quaternion.copy(camera.quaternion);
    object.position.copy(camera.position).addScaledVector(direction, reach);
    this.#offset
      .set(0, -seatHeight * size, 0)
      .applyQuaternion(object.quaternion);
    object.position.add(this.#offset);
    // She turns towards whatever she talks about.
    object.rotateY(isLeft ? 0.12 : -0.28);
    // Leaning back a bit, her face gets more of the light.
    object.rotateX(-0.16);
  }
}
