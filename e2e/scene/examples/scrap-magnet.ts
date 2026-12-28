import {
  type Magnet,
  scrapMagnet as rules,
  type ScrapMagnetDetails,
  Scrapyard,
} from "../../../src/shared/minigames/scrap-magnet.ts";
import { idle, type Input, type Pawn } from "../../../src/shared/movement.ts";
import type { Example } from "./example.ts";

/** The crane only looks for somebody new after so many steps. */
const patience = 110;

export const scrapMagnet: Example = {
  // Two of them hang on the magnet with all their scrap, and a third one is on the
  // way to the press with a full load.
  referenceStep: 50,
  seed: 11,
  figureCount: 4,
  characters: [2, 1, 0, 3, 4, 5],
  own: 1,
  // The rules draw nothing but the seed, and this makes it the same.
  createRandom: (seed) => () => seed / 2 ** 31,

  steer(round) {
    const yard = new Scrapyard(round.details as ScrapMagnetDetails);
    const { operatorCount } = yard;
    return (pawns, step) => {
      yard.learn(round.details as ScrapMagnetDetails);
      const { scraps, loads } = yard.stateAt(step - 1);
      const magnet = yard.findMagnet(pawns);
      return pawns.map((pawn, position) => {
        if (yard.isOperator(position)) {
          const runnerCount = pawns.length - operatorCount;
          const prey =
            operatorCount + (Math.floor(step / patience) % runnerCount);
          const isLoaded = (loads[prey]?.length ?? 0) > 1;
          const keys = hunt(magnet, pawns[prey] ?? pawn, isLoaded);
          return {
            ...keys,
            ...(position > 0 && { x: 0, z: 0 }),
            jump: yard.hasSwitch(position) && keys.jump,
          };
        }
        if (loads[position]?.length === rules.fullLoad) {
          const pressX = (pawn.x < 0 ? -1 : 1) * (yard.pressX + 0.7);
          return runTo(pawn, pressX, pawn.z * 0.5);
        }
        const distance = ({ x, z }: { x: number; z: number }) =>
          Math.hypot(x - pawn.x, z - pawn.z);
        // Everybody has a corner of their own, so that they spread out.
        const goal = scraps.toSorted(
          (one, other) => distance(one) - distance(other),
        )[(position - operatorCount) % 2];
        return goal ? runTo(pawn, goal.x, goal.z) : idle;
      });
    };
  },
};

function steerBy(missing: number): number {
  return Math.abs(missing) < 0.18 ? 0 : Math.sign(missing);
}

function runTo(from: { x: number; z: number }, x: number, z: number): Input {
  return { ...idle, x: steerBy(x - from.x), z: steerBy(z - from.z) };
}

function hunt(magnet: Magnet, prey: Pawn, isLoaded: boolean): Input {
  const isHanging = prey.ride !== undefined;
  const distance = Math.hypot(prey.x - magnet.x, prey.z - magnet.z);
  return {
    // Whoever hangs there is carried to the middle.
    ...(isHanging ? runTo(magnet, 0, 0) : runTo(magnet, prey.x, prey.z)),
    jump: isHanging || (isLoaded && distance < 1.6),
  };
}
