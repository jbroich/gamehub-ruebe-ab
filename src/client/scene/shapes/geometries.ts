import {
  BoxGeometry,
  BufferGeometry,
  CapsuleGeometry,
  CatmullRomCurve3,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  PlaneGeometry,
  RingGeometry,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export type FlatPoint = readonly [x: number, y: number];

export function createBox(
  width: number,
  height: number,
  depth: number,
  rounding: number,
): BufferGeometry {
  // Nobody sees more than one step on an edge that thin.
  const steps = rounding < 0.06 ? 1 : 3;
  return new RoundedBoxGeometry(width, height, depth, steps, rounding);
}

/** A box with sharp edges. For small things that appear many times. */
export function createBlock(
  width: number,
  height: number,
  depth: number,
): BufferGeometry {
  return new BoxGeometry(width, height, depth);
}

/** A box that can bend along its width. */
export function createPlank(
  width: number,
  height: number,
  depth: number,
  segments: number,
): BufferGeometry {
  return new BoxGeometry(width, height, depth, segments);
}

export function createBall(
  radius: number,
  columns: number,
  rows: number,
): BufferGeometry {
  return new SphereGeometry(radius, columns, rows);
}

export function createCylinder(
  topRadius: number,
  bottomRadius: number,
  height: number,
  sides = 40,
  /** More than one row lets it bend. */
  rows = 1,
): BufferGeometry {
  return new CylinderGeometry(topRadius, bottomRadius, height, sides, rows);
}

const clothColumns = 60;
/** Cloth has to bend between the points of its profile. */
const clothRowsPerPoint = 6;

/**
 * Cloth around a body that is open in front, with radius and height from bottom
 * to top. Half of the opening is given as an angle.
 */
export function createCloth(
  profile: readonly FlatPoint[],
  halfOpening: number,
): BufferGeometry {
  const coarse = new LatheGeometry(
    profile.map(([radius, height]) => new Vector2(radius, height)),
    clothColumns,
    halfOpening,
    Math.PI * 2 - halfOpening * 2,
  );
  // More points in the profile would change the light on the cloth, so the
  // finished surface is divided instead.
  const rowCount = (profile.length - 1) * clothRowsPerPoint;
  const geometry = new BufferGeometry();
  for (const name of ["position", "normal"]) {
    const attribute = coarse.getAttribute(name);
    const values: number[] = [];
    const [from, to] = [new Vector3(), new Vector3()];
    for (let column = 0; column <= clothColumns; column++) {
      for (let row = 0; row <= rowCount; row++) {
        const point = Math.min(
          Math.floor(row / clothRowsPerPoint),
          profile.length - 2,
        );
        const first = column * profile.length + point;
        from.fromBufferAttribute(attribute, first);
        to.fromBufferAttribute(attribute, first + 1);
        if (name === "normal") {
          from.normalize();
          to.normalize();
        }
        values.push(...from.lerp(to, row / clothRowsPerPoint - point));
      }
    }
    geometry.setAttribute(name, new Float32BufferAttribute(values, 3));
  }
  const corners: number[] = [];
  for (let column = 0; column < clothColumns; column++) {
    for (let row = 0; row < rowCount; row++) {
      const left = column * (rowCount + 1) + row;
      const right = left + rowCount + 1;
      // In the same order as LatheGeometry, or the light would come from behind.
      corners.push(left, right, left + 1, right + 1, left + 1, right);
    }
  }
  geometry.setIndex(corners);
  return geometry;
}

export function createCone(
  radius: number,
  height: number,
  sides: number,
): BufferGeometry {
  return new ConeGeometry(radius, height, sides);
}

export function createCapsule(
  radius: number,
  length: number,
  sides = 18,
): BufferGeometry {
  return new CapsuleGeometry(radius, length, Math.round(sides / 2.25), sides);
}

export function createRing(
  radius: number,
  thickness: number,
  sides: number,
  /** Around the hole. Small rings get along with fewer. */
  segments = 24,
): BufferGeometry {
  return new TorusGeometry(radius, thickness, sides, segments);
}

export function createPanel(width: number, height: number): BufferGeometry {
  return new PlaneGeometry(width, height);
}

export function createDisc(
  radius: number,
  sides: number,
  firstCorner = 0,
): BufferGeometry {
  return new CircleGeometry(radius, sides, firstCorner);
}

/** A flat one, to be laid around something */
export function createFrame(
  innerRadius: number,
  outerRadius: number,
  sides: number,
  firstCorner = 0,
): BufferGeometry {
  return new RingGeometry(innerRadius, outerRadius, sides, 1, firstCorner);
}

function createOutline(corners: readonly FlatPoint[]): Shape {
  return new Shape(corners.map(([x, y]) => new Vector2(x, y)));
}

/** A flat piece cut along the given corners. */
export function createCutout(corners: readonly FlatPoint[]): BufferGeometry {
  return new ShapeGeometry(createOutline(corners));
}

/** A piece cut along the given corners that is as thick as `depth`. */
export function createSlab(
  corners: readonly FlatPoint[],
  depth: number,
): BufferGeometry {
  return new ExtrudeGeometry(createOutline(corners), {
    depth,
    bevelEnabled: false,
  });
}

export interface TubeOptions {
  radius: number;
  segments: number;
  sides: number;
  isClosed?: boolean;
  /** How far the curve swings out, without it the curve chooses for itself. */
  tension?: number;
}

/** A tube that runs through all points. */
export function createTube(
  points: readonly Vector3[],
  { radius, segments, sides, isClosed = false, tension }: TubeOptions,
): BufferGeometry {
  const curve =
    tension === undefined
      ? new CatmullRomCurve3([...points], isClosed)
      : new CatmullRomCurve3([...points], isClosed, "catmullrom", tension);
  return new TubeGeometry(curve, segments, radius, sides, isClosed);
}
