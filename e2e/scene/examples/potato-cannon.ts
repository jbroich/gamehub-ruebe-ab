import {
  potatoCannon as rules,
  type PotatoCannonDetails,
  Yard,
} from "../../../src/shared/minigames/potato-cannon.ts";
import { idle, type Input, type Pawn } from "../../../src/shared/movement.ts";
import type { Example } from "./example.ts";

/** Where somebody runs, one place after the other, and from which step on. */
type Route = readonly (readonly [from: number, x: number, z: number])[];

/** One for each runner. Beyond the wall is where the wall gets hit. */
const routes: readonly Route[] = [
  [
    [1, -4.9, -2.7],
    [45, -1.5, -1.8],
    [90, 1.9, -1.8],
    [120, 7, -1.4],
  ],
  [
    [8, -4.9, -0.7],
    [50, -2.4, -0.7],
    [95, -1.6, 0.6],
    [150, -1.6, -0.6],
    [170, 1.9, -0.3],
    [240, 7, -0.3],
  ],
  [
    [1, -4.9, 2.6],
    [40, -1.4, 2.5],
    [160, 1.9, 2.6],
    [260, 7, 2.2],
  ],
  [
    [20, -5.2, 1],
    [90, -1.4, 0.9],
    [170, 2, 1],
  ],
];
/** At whom a cannon aims, and from which step on. */
const targets = [
  [0, 1],
  [100, 1],
  [170, 0],
  [230, 2],
] as const;

export const potatoCannon: Example = {
  // Somebody flies back in a cloud of mash, the smoke of the shot is still there,
  // and the own figure is about to knock out the first stone.
  referenceStep: 299,
  seed: 17,
  figureCount: 4,
  characters: [4, 0, 1, 3, 2, 5],
  own: 2,
  // The rules draw nothing but the seed, and this makes it the same.
  createRandom: (seed) => () => seed / 2 ** 31,

  steer({ details }) {
    const yard = new Yard(details as PotatoCannonDetails);
    return (pawns, step) =>
      pawns.map((pawn, position) => {
        if (yard.isGunner(position)) {
          const [, runner] = targets.findLast(([from]) => from <= step) ?? [
            0, 0,
          ];
          const prey = pawns[yard.gunnerCount + runner + position];
          return prey ? aimAt(yard, pawn, position, prey) : idle;
        }
        const route = routes[position - yard.gunnerCount] ?? [];
        const goal = route.findLast(([from]) => from <= step);
        return goal ? runTo(pawn, goal[1], goal[2]) : idle;
      });
  },
};

function runTo(pawn: Pawn, x: number, z: number): Input {
  const steer = (missing: number) =>
    Math.abs(missing) < 0.15 ? 0 : Math.sign(missing);
  return { ...idle, x: steer(x - pawn.x), z: steer(z - pawn.z) };
}

function aimAt(yard: Yard, me: Pawn, position: number, prey: Pawn): Input {
  const pivot = yard.pivotOf(position);
  const missing =
    me.facingX * (prey.z - pivot.z) - me.facingZ * (prey.x - pivot.x);
  const isReady = me.shoveCoolDownSteps === 0;
  return {
    ...idle,
    z: Math.abs(missing) < 0.25 ? 0 : -Math.sign(missing),
    jump: isReady && Math.abs(missing) < 0.3 && prey.x > rules.columns[0],
  };
}
