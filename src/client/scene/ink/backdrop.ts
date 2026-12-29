import {
  BufferAttribute,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  type PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Vector3,
} from "three";
import { describeTone } from "./baker.ts";
import { type InkMaterials, writeInk } from "./ink-materials.ts";
import type { Drawing } from "./paint.ts";
import type { Tone } from "./tone.ts";

const distance = 170;
/** How much larger than the picture the plane is, for when the camera turns. */
const margin = 5;

/** A picture far behind the scene, which goes wherever the camera goes. */
export class Backdrop {
  readonly mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
  readonly #offset: Vector3;
  readonly #facing = new Quaternion();
  readonly #turn = new Quaternion();
  readonly #direction = new Vector3();
  readonly #aside: number;

  /**
   * The drawing fills exactly what `camera` sees now.
   * @param reach How much further than that the drawing goes to each side and
   * upwards, as shares of what the camera sees. With more at the sides, the
   * picture passes by as soon as the camera turns.
   * @param tone How far it steps back behind everything in front of it.
   */
  constructor(
    camera: PerspectiveCamera,
    drawing: Drawing,
    materials: InkMaterials,
    reach = { aside: 0, above: 0 },
    tone?: Tone,
  ) {
    const slope = Math.tan(MathUtils.degToRad(camera.fov / 2));
    const height = 2 * distance * slope;
    const geometry = new PlaneGeometry(
      height * camera.aspect * margin,
      height * margin,
    );
    const uv = geometry.getAttribute("uv");
    for (let corner = 0; corner < uv.count; corner++) {
      // Outside of the drawing, its outermost pixels go on.
      uv.setXY(
        corner,
        ((uv.getX(corner) - 0.5) * margin) / (1 + 2 * reach.aside) + 0.5,
        ((uv.getY(corner) - 0.5) * margin + 0.5) / (1 + reach.above),
      );
    }
    // The number 0 belongs to nothing else, so everything in front of the sky
    // gets a thick outline.
    const numbers = new Uint8Array(uv.count * 4);
    geometry.setAttribute("inkNumbers", new BufferAttribute(numbers, 4, true));
    if (tone) {
      const tones = new Uint8Array(
        Array.from({ length: uv.count }, () => describeTone(tone)).flat(),
      );
      geometry.setAttribute("inkTone", new BufferAttribute(tones, 4, true));
    }
    const material = writeInk(
      new MeshBasicMaterial({
        map: materials.textureOf(drawing),
        depthWrite: false,
      }),
      { isDecal: false, focus: tone && { value: new Vector3() } },
    );
    this.mesh = new Mesh(geometry, material);
    this.mesh.quaternion.copy(camera.quaternion);
    this.#facing.copy(camera.quaternion);
    this.#aside = reach.aside;
    this.mesh.renderOrder = -100;
    this.mesh.frustumCulled = false;
    this.#offset = camera
      .getWorldDirection(new Vector3())
      .multiplyScalar(distance);
  }

  /** `drop` lowers the horizon, for when the camera looks down from above. */
  follow(camera: PerspectiveCamera, drop: number): void {
    if (this.#aside > 0) this.#turnWith(camera);
    const offset = this.#direction.copy(this.#offset);
    offset.applyQuaternion(this.#turn);
    this.mesh.position.copy(camera.position).add(offset);
    this.mesh.position.y -= drop;
  }

  /** Always faces the camera, which sees another part of the picture instead. */
  #turnWith(camera: PerspectiveCamera): void {
    const { x, z } = camera.getWorldDirection(this.#direction);
    const angle = Math.atan2(x, -z);
    this.#turn.setFromAxisAngle(camera.up, -angle);
    this.mesh.quaternion.copy(this.#turn).multiply(this.#facing);
    const slope = Math.tan(MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
    const seen = angle / (2 * Math.atan(slope));
    this.mesh.material.map?.offset.setX(seen / (1 + 2 * this.#aside));
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
