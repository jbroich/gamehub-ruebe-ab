import {
  Ball,
  findPlaceInLane,
  laneHalfWidth,
  type WreckingBallDetails,
} from "../../../src/shared/minigames/wrecking-ball.ts";
import {
  hasFallen,
  idle,
  type Input,
  type Pawn,
} from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

export const wreckingBall: Example = {
  // Splitter has just shoved Baron, who only wanted his wages.
  referenceStep: 34,
  seed: 5,
  figureCount: 4,
  own: 1,
  createRandom,

  /** Two are after the wages, the other two are after them. */
  steer(rules) {
    const ball = new Ball(rules.details as WreckingBallDetails);
    return (pawns, step) => {
      ball.details = rules.details as WreckingBallDetails;
      return pawns.map((pawn, position) =>
        hasFallen(pawn) ? idle : act(ball, pawns, position, step),
      );
    };
  },
};

function act(
  ball: Ball,
  pawns: readonly Pawn[],
  position: number,
  step: number,
): Input {
  const me = pawns[position];
  const shadow = ball.findShadow(step);
  if (!me || !shadow) return idle;
  const { lane, swing } = shadow;
  const walkTo = (x: number, z: number): Input => {
    const direction = (missing: number) =>
      Math.abs(missing) < 0.25 ? 0 : Math.sign(missing);
    return { ...idle, x: direction(x - me.x), z: direction(z - me.z) };
  };
  // Everybody after another one, as long as there are enough.
  const { packets } = ball.details;
  const packet =
    packets[Math.floor(position / 2) % Math.max(1, packets.length)];
  if (!packet) return idle;
  if (position % 2 === 0) {
    if (!packet.taken) return walkTo(packet.x, packet.z);
    // Out to the back, if anybody lets them.
    const { aside } = findPlaceInLane(me, lane);
    return Math.abs(aside) < laneHalfWidth + 0.2 ? walkTo(me.x, -9) : idle;
  }
  const target = pawns[position - 1];
  if (!target || hasFallen(target)) return walkTo(0, -2);
  const distance = Math.hypot(target.x - me.x, target.z - me.z);
  const isLate = step > packet.landsAt + 4 && step >= swing.from;
  if (!isLate) return walkTo(target.x, target.z - 1.5);
  if (distance > 1.7) return walkTo(target.x, target.z);
  return {
    x: (target.x - me.x) / distance,
    z: (target.z - me.z) / distance,
    jump: false,
    shove: step % 2 === 0,
  };
}
