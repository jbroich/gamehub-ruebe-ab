import { Vector3 } from "three";
import type { Figure } from "../figures/figure.ts";

/** So far away from the belly, in meters. */
const reach = 0.12;
const otherHand = new Vector3();

/** Writes into `place` where something is that a figure holds with both hands. */
export function findHeldPlace(figure: Figure, place: Vector3): Vector3 {
  figure.placeOf("leftHand", place);
  figure.placeOf("rightHand", otherHand);
  place.lerp(otherHand, 0.5);
  place.x += Math.sin(figure.heading) * reach;
  place.y += 0.05;
  place.z += Math.cos(figure.heading) * reach;
  return place;
}
