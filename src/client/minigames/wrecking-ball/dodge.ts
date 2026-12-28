import {
  type Ball,
  findPlaceInLane,
  findSwing,
  laneHalfWidth,
} from "../../../shared/minigames/wrecking-ball.ts";
import { hasFallen, type Pawn } from "../../../shared/movement.ts";

/** So close to the ball, somebody already leans out of its way. */
const reach = 2.4;

/**
 * The others are shown in the past, but the ball is where the own pawn needs it.
 * So the ball would run right through whoever gets out of its way at the last
 * moment. This moves them out of it a bit earlier. Whoever did not make it flies
 * anyway, as soon as the news arrive.
 */
export function leanAside(pawn: Pawn, ball: Ball, shownStep: number): Pawn {
  if (hasFallen(pawn) || ball.details.isOver) return pawn;
  const lane = ball.findLane(findSwing(shownStep));
  if (!lane) return pawn;
  const { along, aside } = findPlaceInLane(pawn, lane);
  const distance = Math.abs(
    along - findPlaceInLane(ball.placeAt(shownStep), lane).along,
  );
  const missing = laneHalfWidth - Math.abs(aside);
  if (missing <= 0 || distance >= reach) return pawn;
  const share = Math.min(1, (reach - distance) / (reach / 2));
  const length = Math.hypot(lane.to.x - lane.from.x, lane.to.z - lane.from.z);
  // Whoever already runs goes on in the same direction.
  const across = {
    x: (lane.to.z - lane.from.z) / length,
    z: -(lane.to.x - lane.from.x) / length,
  };
  const pace = pawn.velocityX * across.x + pawn.velocityZ * across.z;
  const side = Math.abs(pace) > 1 ? Math.sign(pace) : aside < 0 ? -1 : 1;
  const way = (side * laneHalfWidth - aside) * share;
  return { ...pawn, x: pawn.x + across.x * way, z: pawn.z + across.z * way };
}
