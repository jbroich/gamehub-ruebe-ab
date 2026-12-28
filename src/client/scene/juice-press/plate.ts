import {
  BufferAttribute,
  BufferGeometry,
  Group,
  type Object3D,
  ShapeUtils,
  Vector2,
} from "three";
import {
  juicePress,
  type Spot,
} from "../../../shared/minigames/juice-press.ts";
import { cel } from "../ink/paint.ts";
import { addPart, addThing } from "../ink/parts.ts";
import type { Workshop } from "../minigame/minigame-scene.ts";
import { plateThickness } from "./measures.ts";

const holeSides = 28;
const { holeRadius, holes, halfDepth } = juicePress;
/** Both sides with all holes in them, the walls of the holes and the edges. */
const mostTriangles =
  2 * (4 + holes.most * (holeSides + 2)) + 2 * holes.most * holeSides + 8;

/**
 * A steel plate whose holes move. It always covers everything below its press,
 * so instead of the plate, only the holes in it wander, and its shape has to be
 * cut out again for every frame.
 */
export class HolePlate {
  readonly object: Object3D;
  readonly #geometry: BufferGeometry;
  readonly #positions: BufferAttribute;
  readonly #normals: BufferAttribute;
  readonly #halfWidth: number;
  readonly #x: number;
  #count = 0;

  constructor({ baker, materials }: Workshop, x: number, halfWidth: number) {
    this.#x = x;
    this.#halfWidth = halfWidth;
    const blank = new BufferGeometry();
    const corners = mostTriangles * 3;
    for (const [name, size] of [
      ["position", 3],
      ["normal", 3],
      ["uv", 2],
    ] as const) {
      const values = new Float32Array(corners * size);
      blank.setAttribute(name, new BufferAttribute(values, size));
    }
    const root = new Group();
    const part = addPart(addThing(root), blank, cel("#97a7ae"));
    // It would be the shadow of all that everybody has to look at.
    part.castShadow = false;
    const [batch] = baker.bake(root);
    if (!batch) throw new Error("There has to be a plate");
    this.object = materials.createGroup([batch]);
    // Three.js measured it while it was empty.
    for (const mesh of this.object.children) mesh.frustumCulled = false;
    this.#geometry = batch.geometry;
    this.#positions = this.#geometry.getAttribute(
      "position",
    ) as BufferAttribute;
    this.#normals = this.#geometry.getAttribute("normal") as BufferAttribute;
  }

  /**
   * @param y The height of the lower side.
   * @param opening How far the holes are open, from 0 to 1.
   */
  show(spots: readonly Spot[], y: number, opening: number): void {
    const radius = holeRadius * opening;
    this.#count = 0;
    const top = y + plateThickness;
    const [left, right] = [
      this.#x - this.#halfWidth,
      this.#x + this.#halfWidth,
    ];
    const edge = [
      new Vector2(left, -halfDepth),
      new Vector2(right, -halfDepth),
      new Vector2(right, halfDepth),
      new Vector2(left, halfDepth),
    ];
    // Clockwise, as holes have to be.
    const cuts = spots.map(({ x, z }) =>
      Array.from({ length: holeSides }, (_, side) => {
        const angle = (-side / holeSides) * Math.PI * 2;
        return new Vector2(
          x + Math.cos(angle) * radius,
          z + Math.sin(angle) * radius,
        );
      }),
    );
    const points = [...edge, ...cuts.flat()];
    for (const [a = 0, b = 0, c = 0] of ShapeUtils.triangulateShape(
      edge,
      cuts,
    )) {
      const face = [points[a], points[b], points[c]] as const;
      const [one, two, three] = face;
      if (!one || !two || !three) continue;
      this.#addFlat([one, three, two], top, 1);
      this.#addFlat([one, two, three], y, -1);
    }
    this.#addWall(edge, y, top);
    for (const cut of cuts) this.#addWall(cut, y, top);
    this.#geometry.setDrawRange(0, this.#count);
    this.#positions.needsUpdate = true;
    this.#normals.needsUpdate = true;
  }

  #addFlat(corners: readonly Vector2[], y: number, up: number): void {
    for (const { x, y: z } of corners) this.#add(x, y, z, 0, up, 0);
  }

  /** Around a line that is closed. Looks to its right side. */
  #addWall(line: readonly Vector2[], from: number, to: number): void {
    line.forEach((here, index) => {
      const next = line[(index + 1) % line.length] ?? here;
      const length = here.distanceTo(next) || 1;
      const x = (next.y - here.y) / length;
      const z = -(next.x - here.x) / length;
      for (const [{ x: atX, y: atZ }, y] of [
        [here, from],
        [here, to],
        [next, to],
        [here, from],
        [next, to],
        [next, from],
      ] as const) {
        this.#add(atX, y, atZ, x, 0, z);
      }
    });
  }

  #add(
    x: number,
    y: number,
    z: number,
    normalX: number,
    normalY: number,
    normalZ: number,
  ): void {
    if (this.#count >= this.#positions.count) return;
    this.#positions.setXYZ(this.#count, x, y, z);
    this.#normals.setXYZ(this.#count, normalX, normalY, normalZ);
    this.#count++;
  }
}
