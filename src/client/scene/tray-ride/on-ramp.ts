import { Group, type Object3D } from "three";
import { type IceRamp, iceRamp } from "../../../shared/minigames/ice-ramp.ts";
import type { Paint } from "../ink/paint.ts";
import { addDecal, addPart, type Part } from "../ink/parts.ts";
import { createCutout, type FlatPoint } from "../shapes/geometries.ts";

/** How steep the ramp is, as an angle. */
export const slant = Math.atan(iceRamp.slope);
/** From here on, the floor is flat. */
export const footWay = iceRamp.length + 3;

/** So steep it is there. */
export function slantAt(way: number): number {
  return way < footWay ? slant : 0;
}

/** Everything in the group lies on the ice there, with -z down the ramp. */
export function addOnRamp(
  parent: Object3D,
  ramp: IceRamp,
  way: number,
  x: number,
): Group {
  const group = new Group();
  group.position.set(x, ramp.floorAt(way), -way);
  group.rotation.x = -slantAt(way);
  parent.add(group);
  return group;
}

interface Strip {
  readonly from: number;
  readonly to: number;
  /** Both edges, by how far down it is. */
  left(way: number): number;
  right(way: number): number;
  readonly lift?: number;
}

/** A piece of ground that follows the bends. It must not cross the foot. */
export function addStrip(
  parent: Object3D,
  ramp: IceRamp,
  { from, to, left, right, lift = 0 }: Strip,
  paint: Paint,
  isDecal = false,
): Part {
  const angle = slantAt((from + to) / 2);
  const parts = Math.max(1, Math.ceil(to - from));
  const ways = Array.from(
    { length: parts + 1 },
    (_, part) => from + ((to - from) * part) / parts,
  );
  const lay = (x: number, way: number): FlatPoint => [
    x,
    (way - from) / Math.cos(angle),
  ];
  const corners = [
    ...ways.map((way) => lay(left(way), way)).toReversed(),
    ...ways.map((way) => lay(right(way), way)),
  ];
  const add = isDecal ? addDecal : addPart;
  const place = [0, ramp.floorAt(from) + lift, -from] as const;
  const strip = add(parent, createCutout(corners), paint, place);
  strip.rotation.x = -Math.PI / 2 - angle;
  return strip;
}
