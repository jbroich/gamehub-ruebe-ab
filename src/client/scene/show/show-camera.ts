import { MathUtils, PerspectiveCamera } from "three";
import type { StageShot } from "../../ending/stage-layout.ts";

/** From far away, whoever stands at the edge looks like everybody else. */
const distance = 15;
/** A bit above everybody's head, so that the crates have a top. */
const eyeHeight = 3.3;
const shakeSeconds = 0.45;

/**
 * Looks straight at the stage. Whatever stands on its middle line appears where
 * the shot says to the pixel, so that labels can follow the same numbers.
 */
export class ShowCamera {
  readonly camera = new PerspectiveCamera(30, 16 / 9, 1, 120);
  #aspect = 16 / 9;
  #shakeStrength = 0;
  #shakeAge = shakeSeconds;

  setAspect(aspect: number): void {
    this.#aspect = aspect;
  }

  /** `strength` is about how many meters the picture jumps. */
  shake(strength: number): void {
    this.#shakeStrength = strength;
    this.#shakeAge = 0;
  }

  show({ x, y, height }: StageShot, seconds: number): void {
    const { camera } = this;
    camera.position.set(x, eyeHeight, distance);
    camera.rotation.set(0, 0, 0);
    this.#shakeAge += seconds;
    const left = Math.max(0, 1 - this.#shakeAge / shakeSeconds);
    if (left > 0) {
      const strength = this.#shakeStrength * left ** 2;
      camera.translateX(strength * Math.sin(this.#shakeAge * 71));
      camera.translateY(strength * Math.sin(this.#shakeAge * 93));
    }
    camera.fov = 2 * MathUtils.radToDeg(Math.atan(height / 2 / distance));
    // Moves the lens instead of tilting the camera, or walls would lean.
    const down = (eyeHeight - y) / height;
    camera.setViewOffset(this.#aspect, 1, 0, down, this.#aspect, 1);
    camera.updateMatrixWorld();
  }
}
