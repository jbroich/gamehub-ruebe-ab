import {
  BufferAttribute,
  BufferGeometry,
  Color,
  type Object3D,
  type Vector3,
} from "three";
import type { Place } from "../../../shared/minigames/night-watchman.ts";
import type { Obstacle } from "../../../shared/movement.ts";
import { traceLight } from "../../minigames/night-watchman/light.ts";
import { flat, type Paint } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import type { Workshop } from "../minigame/minigame-scene.ts";
import {
  backWallZ,
  chair,
  leftWallX,
  lightFrontZ,
  lightStart,
} from "./measures.ts";

/** Three crates have twelve corners, and each of them bends the light. */
const mostRays = 48;
const room = { left: leftWallX, back: backWallZ, front: lightFrontZ };
const floorHeight = 0.018;

/** A sheet of light whose corners change with every frame. */
class Sheet {
  readonly object: Object3D;
  readonly #positions: Float32Array;
  readonly #attribute: BufferAttribute;
  readonly #geometry = new BufferGeometry();
  #count = 0;

  constructor({ materials }: Workshop, paint: Paint, mostCorners: number) {
    this.#positions = new Float32Array(mostCorners * 3);
    this.#attribute = new BufferAttribute(this.#positions, 3);
    const color = new Color(paint.color);
    const colors = new Float32Array(mostCorners * 3);
    for (let corner = 0; corner < mostCorners; corner++) {
      colors.set([color.r, color.g, color.b], corner * 3);
    }
    this.#geometry.setAttribute("position", this.#attribute);
    this.#geometry.setAttribute("color", new BufferAttribute(colors, 3));
    // Light is no thing, so nothing around it gets an outline.
    const numbers = new Uint8Array(mostCorners * 4);
    this.#geometry.setAttribute(
      "inkNumbers",
      new BufferAttribute(numbers, 4, true),
    );
    this.object = materials.createGroup([
      {
        geometry: this.#geometry,
        paint,
        isDecal: true,
        castsShadow: false,
        isJointed: false,
      },
    ]);
    for (const mesh of this.object.children) mesh.frustumCulled = false;
  }

  begin(): void {
    this.#count = 0;
  }

  add(x: number, y: number, z: number): void {
    this.#positions.set([x, y, z], this.#count * 3);
    this.#count++;
  }

  end(): void {
    this.#geometry.setDrawRange(0, this.#count);
    this.#attribute.needsUpdate = true;
  }
}

/**
 * The light of the torch: a hard patch on the floor, with the shadows of all
 * crates cut out of it, and a haze in the air above it. The patch is exactly
 * where the rules see somebody.
 */
export class TorchLight {
  readonly objects: readonly Object3D[];
  readonly #patch: Sheet;
  readonly #haze: Sheet;

  constructor(workshop: Workshop) {
    const patch = flat(palette.lampLight, { opacity: 0.68 });
    this.#patch = new Sheet(workshop, patch, mostRays * 6);
    const haze = flat(palette.lampLight, { opacity: 0.13 });
    this.#haze = new Sheet(workshop, haze, mostRays * 3);
    this.objects = [this.#patch.object, this.#haze.object];
  }

  /** @param beam Where the torch points, or nothing while it is off. */
  show(
    beam: number | undefined,
    glass: Vector3,
    cover: readonly Obstacle[],
  ): void {
    for (const object of this.objects) object.visible = beam !== undefined;
    if (beam === undefined) return;
    const ends = traceLight(beam, cover, room).slice(0, mostRays + 1);
    this.#patch.begin();
    this.#haze.begin();
    let before: Place | undefined;
    for (const end of ends) {
      if (before) this.#addRay(before, end, glass);
      before = end;
    }
    this.#patch.end();
    this.#haze.end();
  }

  #addRay(one: Place, other: Place, glass: Vector3): void {
    const [oneStart, otherStart] = [startOf(one), startOf(other)];
    const patch = this.#patch;
    for (const { x, z } of [
      oneStart,
      one,
      otherStart,
      otherStart,
      one,
      other,
    ]) {
      patch.add(x, floorHeight, z);
    }
    this.#haze.add(...glass.toArray());
    this.#haze.add(one.x, floorHeight, one.z);
    this.#haze.add(other.x, floorHeight, other.z);
  }
}

/** Right below his arm, the light does not reach the floor yet. */
function startOf({ x, z }: Place): Place {
  const [wayX, wayZ] = [x - chair.x, z - chair.z];
  const share = lightStart / Math.hypot(wayX, wayZ);
  return { x: chair.x + wayX * share, z: chair.z + wayZ * share };
}
