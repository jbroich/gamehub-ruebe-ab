import {
  type BulkyWasteDetails,
  findRadius,
  findYard,
  isInOnePiece,
  isJunk,
} from "../../../src/shared/minigames/bulky-waste.ts";
import { idle, type Input, type Pawn } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

export const bulkyWaste: Example = {
  // Baron lies below a bathtub, and what he had is there for everybody.
  referenceStep: 722,
  seed: 300,
  figureCount: 4,
  own: 1,
  createRandom,

  /** All of them run after whatever is good. The second half never looks up. */
  steer: (rules) => (pawns, step) =>
    pawns.map((pawn, position) =>
      act(rules.details as BulkyWasteDetails, pawn, position, step),
    ),
};

function act(
  { drops, loose, figureCount }: BulkyWasteDetails,
  me: Pawn,
  position: number,
  step: number,
): Input {
  const distanceTo = ({ x, z }: { x: number; z: number }) =>
    Math.hypot(x - me.x, z - me.z);
  const walkTo = (x: number, z: number): Input => {
    const direction = (missing: number) =>
      Math.abs(missing) < 0.25 ? 0 : Math.sign(missing);
    return { ...idle, x: direction(x - me.x), z: direction(z - me.z) };
  };
  const danger = drops.find(
    ({ kind, landsAt, ...place }) =>
      isJunk(kind) &&
      landsAt >= step &&
      landsAt - step < 24 &&
      distanceTo(place) < findRadius(kind, figureCount) + 0.4,
  );
  if (danger && position < figureCount / 2) {
    const { halfWidth } = findYard(figureCount);
    const side = me.x > danger.x ? 1 : -1;
    const isWall = Math.abs(me.x + side * 1.5) > halfWidth;
    return walkTo(me.x + (isWall ? -side : side) * 3, me.z);
  }
  const goals = [
    ...drops.filter(
      (drop) => !isJunk(drop.kind) && !drop.taken && isInOnePiece(drop, step),
    ),
    ...loose,
  ].toSorted((one, other) => distanceTo(one) - distanceTo(other));
  const goal = goals[position % 2] ?? goals[0];
  return goal ? walkTo(goal.x, goal.z) : idle;
}
