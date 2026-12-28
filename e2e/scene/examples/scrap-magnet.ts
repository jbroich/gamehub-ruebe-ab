import {
  scrapMagnet as rules,
  type ScrapMagnetDetails,
  Scrapyard,
} from "../../../src/shared/minigames/scrap-magnet.ts";
import { idle, type Input, type Pawn } from "../../../src/shared/movement.ts";
import type { Example } from "./example.ts";

/** How much each of the runners wants to carry before going to the press. */
const wishes = [2, 3, 1, 2] as const;
/** The crane only looks for somebody new after so many steps. */
const patience = 90;

export const scrapMagnet: Example = {
  // Two at once hang on the magnet with everything they carried, one of them is
  // the own figure, and the press is only half full.
  referenceStep: 677,
  seed: 11,
  figureCount: 4,
  characters: [2, 1, 0, 3, 4, 5],
  own: 1,
  // The rules draw nothing but the seed, and this makes it the same.
  createRandom: (seed) => () => seed / 2 ** 31,

  steer(round) {
    const yard = new Scrapyard(round.details as ScrapMagnetDetails);
    return (pawns, step) => {
      yard.learn(round.details as ScrapMagnetDetails);
      const { scraps, loads } = yard.stateAt(step - 1);
      return pawns.map((pawn, position) => {
        const { operatorCount } = yard;
        if (yard.isOperator(position)) {
          const runnerCount = pawns.length - operatorCount;
          const runner = Math.floor(step / patience) % runnerCount;
          const prey = pawns[operatorCount + runner];
          const isLoaded = (loads[operatorCount + runner]?.length ?? 0) > 0;
          return prey ? hunt(yard, pawns, prey, isLoaded) : idle;
        }
        const load = loads[position]?.length ?? 0;
        const wish = wishes[position - operatorCount] ?? 2;
        const pressX = (pawn.x < 0 ? -1 : 1) * (rules.pressX + 0.7);
        if (load >= wish) return runTo(pawn, pressX, pawn.z * 0.5);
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

function runTo(pawn: Pawn, x: number, z: number): Input {
  return { ...idle, x: steerBy(x - pawn.x), z: steerBy(z - pawn.z) };
}

function hunt(
  yard: Scrapyard,
  pawns: readonly Pawn[],
  prey: Pawn,
  isLoaded: boolean,
): Input {
  const magnet = yard.findMagnet(pawns);
  const [x, z] = [
    prey.x + prey.velocityX * 0.2 - magnet.x,
    prey.z + prey.velocityZ * 0.2 - magnet.z,
  ];
  const isAbove = Math.hypot(x, z) < 0.7;
  return {
    ...idle,
    x: steerBy(x),
    z: steerBy(z),
    jump: isLoaded && isAbove && prey.staggerSteps === 0,
  };
}
