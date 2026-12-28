import {
  type BufferAttribute,
  type Material,
  Mesh,
  type Object3D,
  SkinnedMesh,
  Vector3,
} from "three";

/** Three numbers for every point, in the scene. */
interface Shape {
  readonly key: string;
  readonly points: Float32Array;
}

/** So far above a sole, something is still below it and not beside it. */
const tolerance = 0.3;

function isSolid({ material }: Mesh): boolean {
  const materials: Material[] = Array.isArray(material) ? material : [material];
  // Light, glass and vinegar carry nobody.
  return !materials.some(({ transparent }) => transparent);
}

/** Changes whenever a mesh or one of its joints is somewhere else. */
function keyOf(mesh: Mesh): string {
  const joints = mesh instanceof SkinnedMesh ? mesh.skeleton.bones : [];
  return [mesh, ...joints]
    .map(({ matrixWorld }) =>
      matrixWorld.elements.map((number) => number.toFixed(3)).join(),
    )
    .join(";");
}

/**
 * Finds out how high the ground is in a scene, from the same triangles that are
 * drawn. Whatever the rules say about it does not matter here.
 */
export class Ground {
  readonly #shapes = new WeakMap<Mesh, Shape>();
  readonly #isGround: (object: Object3D) => boolean;
  #meshes: Mesh[] = [];

  /** @param isGround Leaves out the figures, and whatever hangs on them. */
  constructor(isGround: (object: Object3D) => boolean) {
    this.#isGround = isGround;
  }

  /** Has to be called once the scene has moved. */
  update(root: Object3D): void {
    root.updateMatrixWorld(true);
    this.#meshes = [];
    this.#collect(root);
  }

  #collect(object: Object3D): void {
    if (!object.visible || !this.#isGround(object)) return;
    if (object instanceof Mesh && isSolid(object)) this.#meshes.push(object);
    for (const child of object.children) this.#collect(child);
  }

  /** How far it is from each of these places down to the ground. */
  gapsBelow(places: readonly Vector3[]): number[] {
    const heights = places.map(() => -Infinity);
    const [west, east] = extentOf(places.map(({ x }) => x));
    const [north, south] = extentOf(places.map(({ z }) => z));
    for (const mesh of this.#meshes) {
      const points = this.#pointsOf(mesh);
      const index = mesh.geometry.index?.array;
      const count = index?.length ?? points.length / 3;
      const cornerAt = (position: number) =>
        3 * (index ? (index[position] ?? 0) : position);
      for (let position = 0; position < count; position += 3) {
        const a = cornerAt(position);
        const b = cornerAt(position + 1);
        const c = cornerAt(position + 2);
        // Almost everything is far away from all of them.
        if (isOutside(points, a, b, c, west, east)) continue;
        if (isOutside(points, a + 2, b + 2, c + 2, north, south)) continue;
        places.forEach((place, number) => {
          const height = heightAt(points, a, b, c, place);
          if (height === undefined || height > place.y + tolerance) return;
          heights[number] = Math.max(heights[number] ?? height, height);
        });
      }
    }
    return places.map(({ y }, number) => y - (heights[number] ?? -Infinity));
  }

  #pointsOf(mesh: Mesh): Float32Array {
    const key = keyOf(mesh);
    const known = this.#shapes.get(mesh);
    if (known?.key === key) return known.points;
    const { count } = mesh.geometry.getAttribute("position") as BufferAttribute;
    const points = known?.points ?? new Float32Array(3 * count);
    if (mesh instanceof SkinnedMesh) mesh.skeleton.update();
    const point = new Vector3();
    for (let number = 0; number < count; number++) {
      mesh.getVertexPosition(number, point).applyMatrix4(mesh.matrixWorld);
      point.toArray(points, 3 * number);
    }
    this.#shapes.set(mesh, { key, points });
    return points;
  }
}

function extentOf(numbers: readonly number[]): [number, number] {
  return [Math.min(...numbers), Math.max(...numbers)];
}

/** Whether three numbers are all below or all above a range. */
function isOutside(
  numbers: Float32Array,
  a: number,
  b: number,
  c: number,
  from: number,
  to: number,
): boolean {
  const [one = 0, two = 0, three = 0] = [numbers[a], numbers[b], numbers[c]];
  return (
    (one < from && two < from && three < from) ||
    (one > to && two > to && three > to)
  );
}

/** How high a triangle is at this place, or nothing if it is beside it. */
function heightAt(
  points: Float32Array,
  a: number,
  b: number,
  c: number,
  { x, z }: Vector3,
): number | undefined {
  const [ax = 0, ay = 0, az = 0] = [points[a], points[a + 1], points[a + 2]];
  const [bx = 0, by = 0, bz = 0] = [points[b], points[b + 1], points[b + 2]];
  const [cx = 0, cy = 0, cz = 0] = [points[c], points[c + 1], points[c + 2]];
  const area = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
  // Seen from above, a wall is only a line.
  if (Math.abs(area) < 1e-9) return undefined;
  const shareA = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / area;
  const shareB = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / area;
  const shareC = 1 - shareA - shareB;
  if (shareA < 0 || shareB < 0 || shareC < 0) return undefined;
  return shareA * ay + shareB * by + shareC * cy;
}
