import {
  type AlleyPaintersDetails,
  findEmptySteps,
  Floor,
} from "../../../src/shared/minigames/alley-painters.ts";
import { idle, type Input, type Pawn } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

const directions = [-1, 0, 1].flatMap((x) => [-1, 0, 1].map((z) => ({ x, z })));
/** So long, everybody runs in the same direction. */
const habit = 16;

export const alleyPainters: Example = {
  // Somebody was just drenched, and everybody has a piece of the alley.
  referenceStep: 300,
  seed: 1,
  figureCount: 4,
  own: 1,
  createRandom,

  /** Everybody goes to where the least of their own paint is. */
  steer(rules) {
    const { figureCount } = rules.details as AlleyPaintersDetails;
    const floor = new Floor(figureCount);
    const courses: { x: number; z: number }[] = [];
    return (pawns, step) => {
      floor.learn((rules.details as AlleyPaintersDetails).report);
      return pawns.map((pawn, position) => {
        const target = findVictim(pawns, position);
        if (target && step > 60 && findEmptySteps(pawn) === 0) {
          return {
            x: Math.sign(target.x - pawn.x),
            z: Math.sign(target.z - pawn.z),
            jump: false,
            shove: step % 2 === 0,
          };
        }
        if ((step + 5 * position) % habit === 0 || !courses[position]) {
          courses[position] = chooseCourse(floor, pawn, position);
        }
        return { ...idle, ...courses[position] } satisfies Input;
      });
    };
  },
};

function findVictim(
  pawns: readonly Pawn[],
  position: number,
): Pawn | undefined {
  const me = pawns[position] as Pawn;
  return pawns.find(
    (pawn, index) =>
      index !== position &&
      !pawn.firmSteps &&
      Math.hypot(pawn.x - me.x, pawn.z - me.z) < 1.6,
  );
}

function chooseCourse(floor: Floor, { x, z }: Pawn, position: number) {
  const rate = (direction: { x: number; z: number }) =>
    [0.8, 1.6, 2.4, 3.2].filter((way) => {
      const cell = floor.findCell(x + direction.x * way, z + direction.z * way);
      return cell >= 0 && floor.colors[cell] !== position + 1;
    }).length;
  // Everybody prefers another direction, or all of them would end up together.
  const mine = [...directions.slice(2 * position), ...directions];
  return mine.reduce((best, next) => (rate(next) > rate(best) ? next : best));
}
