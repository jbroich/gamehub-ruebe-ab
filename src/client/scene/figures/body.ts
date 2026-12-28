import {
  BufferGeometry,
  CatmullRomCurve3,
  Float32BufferAttribute,
  type Object3D,
  PlaneGeometry,
  Vector3,
} from "three";
import { type Drawing, flat, type Paint } from "../ink/paint.ts";
import { addDecal, addPart, type Part } from "../ink/parts.ts";
import type { FlatPoint } from "../shapes/geometries.ts";

export interface BodyShape {
  /** Radius and height from bottom to top. A smooth curve runs through them. */
  readonly profile: readonly FlatPoint[];
  /** How deep the body is compared to its width. */
  readonly depth: number;
  /** Nobody grows straight: moves the middle of the body at a given height. */
  readonly bendAt: (height: number) => FlatPoint;
  readonly paint: Paint;
  readonly ribs?: { readonly count: number; readonly strength: number };
  /** How many pieces it consists of. Whoever wears much needs fewer. */
  readonly detail?: { readonly columns: number; readonly rows: number };
  /**
   * Which part of the picture belongs to the body, from the bottom. Clothes can
   * use the rest, so that both need only one draw call.
   */
  readonly drawingShare?: number;
}

const usualDetail = { columns: 64, rows: 64 };
/** Fine enough to follow the bends of the body without sinking into it. */
const faceSteps = 40;

/** The trunk of a vegetable, turned like on a lathe. */
export class Body {
  readonly #shape: BodyShape;
  readonly #outline: Vector3[];

  constructor(shape: BodyShape) {
    this.#shape = shape;
    const points = shape.profile.map(
      ([radius, height]) => new Vector3(radius, height, 0),
    );
    const { rows } = shape.detail ?? usualDetail;
    this.#outline = new CatmullRomCurve3(points).getPoints(rows);
  }

  addTo(figure: Object3D): Part {
    return addPart(figure, this.#createGeometry(), this.#shape.paint);
  }

  /** The middle of the body at this height. */
  centerAt(height: number): Vector3 {
    const [x, z] = this.#shape.bendAt(height);
    return new Vector3(x, height, z);
  }

  /** The point on the front that a player sees at `x` and `height`. */
  frontAt(x: number, height: number, distance = 0.012): Vector3 {
    const { depth, ribs } = this.#shape;
    const radius = this.#radiusAt(height) * (1 + (ribs?.strength ?? 0));
    const widest = radius * 0.985;
    const across = Math.max(-widest, Math.min(widest, x));
    const forward = Math.sqrt(Math.max(0, radius ** 2 - across ** 2)) * depth;
    return this.centerAt(height).add(
      new Vector3(across, 0, forward + distance),
    );
  }

  /** Bends a face around the body, whose middle is at `height`. */
  addFace(
    figure: Object3D,
    face: Drawing,
    size: { width: number; height: number },
    height: number,
  ): void {
    const geometry = new PlaneGeometry(
      size.width,
      size.height,
      faceSteps,
      faceSteps,
    );
    const position = geometry.getAttribute("position");
    for (let point = 0; point < position.count; point++) {
      const { x, y, z } = this.frontAt(
        position.getX(point),
        position.getY(point) + height,
      );
      position.setXYZ(point, x, y, z);
    }
    addDecal(
      figure,
      geometry,
      flat("#ffffff", { drawing: face, isPulledForward: true }),
    );
  }

  #radiusAt(height: number): number {
    for (let row = 1; row < this.#outline.length; row++) {
      const below = this.#outline[row - 1];
      const above = this.#outline[row];
      if (!below || !above || above.y < height) continue;
      const progress =
        (height - below.y) / Math.max(0.00001, above.y - below.y);
      return Math.max(0, below.x + (above.x - below.x) * progress);
    }
    return 0;
  }

  #createGeometry(): BufferGeometry {
    const { profile, depth, bendAt, ribs, drawingShare = 1 } = this.#shape;
    const { columns: columnCount } = this.#shape.detail ?? usualDetail;
    const bottom = profile[0]?.[1] ?? 0;
    const top = profile.at(-1)?.[1] ?? 0;
    const positions: number[] = [];
    const drawingPoints: number[] = [];
    for (const { x: radius, y: height } of this.#outline) {
      const [bendX, bendZ] = bendAt(height);
      for (let column = 0; column <= columnCount; column++) {
        const angle = ((column / columnCount) * 2 - 1) * Math.PI;
        const bulge = ribs ? ribs.strength * Math.cos(ribs.count * angle) : 0;
        const reach = radius * (1 + bulge);
        positions.push(
          Math.sin(angle) * reach + bendX,
          height,
          Math.cos(angle) * reach * depth + bendZ,
        );
        drawingPoints.push(
          column / columnCount,
          ((height - bottom) / (top - bottom)) * drawingShare,
        );
      }
    }
    const corners: number[] = [];
    for (let row = 0; row < this.#outline.length - 1; row++) {
      for (let column = 0; column < columnCount; column++) {
        const below = row * (columnCount + 1) + column;
        const above = below + columnCount + 1;
        corners.push(below, below + 1, above, above, below + 1, above + 1);
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new Float32BufferAttribute(drawingPoints, 2));
    geometry.setIndex(corners);
    geometry.computeVertexNormals();
    return geometry;
  }
}
