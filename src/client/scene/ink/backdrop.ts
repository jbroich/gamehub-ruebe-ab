import {
  BufferAttribute,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  type PerspectiveCamera,
  PlaneGeometry,
  Vector3,
} from "three";
import { type InkMaterials, writeInk } from "./ink-materials.ts";
import type { Drawing } from "./paint.ts";

const distance = 170;
/** How much larger than the picture the plane is, for when the camera turns. */
const margin = 5;

/** A picture far behind the scene, which goes wherever the camera goes. */
export class Backdrop {
  readonly mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
  readonly #offset: Vector3;

  /** The drawing fills exactly what `camera` sees now. */
  constructor(
    camera: PerspectiveCamera,
    drawing: Drawing,
    materials: InkMaterials,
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
        (uv.getX(corner) - 0.5) * margin + 0.5,
        (uv.getY(corner) - 0.5) * margin + 0.5,
      );
    }
    // The number 0 belongs to nothing else, so everything in front of the sky
    // gets a thick outline.
    const numbers = new Uint8Array(uv.count * 4);
    geometry.setAttribute("inkNumbers", new BufferAttribute(numbers, 4, true));
    const material = writeInk(
      new MeshBasicMaterial({
        map: materials.textureOf(drawing),
        depthWrite: false,
      }),
      { isDecal: false },
    );
    this.mesh = new Mesh(geometry, material);
    this.mesh.quaternion.copy(camera.quaternion);
    this.mesh.renderOrder = -100;
    this.mesh.frustumCulled = false;
    this.#offset = camera
      .getWorldDirection(new Vector3())
      .multiplyScalar(distance);
  }

  /** `drop` lowers the horizon, for when the camera looks down from above. */
  follow(camera: PerspectiveCamera, drop: number): void {
    this.mesh.position.copy(camera.position).add(this.#offset);
    this.mesh.position.y -= drop;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
