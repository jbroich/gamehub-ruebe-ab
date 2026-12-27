import {
  BufferGeometry,
  CapsuleGeometry,
  CatmullRomCurve3,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  PlaneGeometry,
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
): BufferGeometry {
  return new CylinderGeometry(topRadius, bottomRadius, height, sides);
}

export function createCone(
  radius: number,
  height: number,
  sides: number,
): BufferGeometry {
  return new ConeGeometry(radius, height, sides);
}

export function createCapsule(radius: number, length: number): BufferGeometry {
  return new CapsuleGeometry(radius, length, 8, 18);
}

export function createRing(
  radius: number,
  thickness: number,
  sides: number,
): BufferGeometry {
  return new TorusGeometry(radius, thickness, sides, 24);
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
