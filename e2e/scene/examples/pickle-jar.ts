import type { MinigameRules } from "../../../src/shared/minigames/rules.ts";
import { findDistance } from "../../../src/shared/minigames/circle.ts";
import {
  findRidden,
  isLying,
  Jar,
  type PickleJarDetails,
} from "../../../src/shared/minigames/pickle-jar.ts";
import { idle, type Input, type Pawn } from "../../../src/shared/movement.ts";
import type { Example } from "./example.ts";

export const pickleJar: Example = {
  // Knarz has just fallen in, one slice cracks, and Splitter's goes down.
  referenceStep: 420,
  seed: 6,
  figureCount: 4,
  own: 1,
  // The rules draw nothing but the seed of the jar, and this makes it the same.
  createRandom: (seed) => () => seed / 2 ** 31,

  /** Everybody wants to be on the closest slice that still lies high. */
  steer(rules: MinigameRules) {
    const jar = new Jar(rules.details as PickleJarDetails);
    return (pawns, step) => {
      jar.details = rules.details as PickleJarDetails;
      return pawns.map((pawn, position) => hop(jar, pawn, position, step));
    };
  },
};

function hop(jar: Jar, pawn: Pawn, position: number, step: number): Input {
  const slices = jar.slicesAt(step);
  const mine = findRidden(pawn, slices);
  const isGood = mine && mine.soak < 0.6 && mine.softness < 0.5;
  const goals = slices
    .filter((slice) => !slice.isUnder && slice.soak < 0.5)
    .filter((slice) => isGood || slice.index !== mine?.index)
    .toSorted(
      (one, other) => findDistance(one, pawn) - findDistance(other, pawn),
    );
  const goal = isGood ? mine : goals[0];
  if (!goal) return idle;
  const distance = findDistance(goal, pawn) - goal.radius;
  const direction = (missing: number) =>
    Math.abs(missing) < 0.25 ? 0 : Math.sign(missing);
  const isReady = isLying(pawn)
    ? distance < 0.8
    : mine !== undefined && !isGood && findDistance(mine, pawn) > 0.7;
  return {
    x: direction(goal.x - pawn.x),
    z: direction(goal.z - pawn.z),
    jump: isReady,
    shove: position === 1 && step % 50 === 25,
  };
}
