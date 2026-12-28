import {
  CrateYard,
  forklift as rules,
  sideOf,
  type ForkliftDetails,
} from "../../../src/shared/minigames/forklift.ts";
import { idle, type Input } from "../../../src/shared/movement.ts";
import { placeOn } from "../../../src/shared/vehicle.ts";
import type { Example } from "./example.ts";

export const forklift: Example = {
  // One comes home with a crate, the other one just lifts one, and both of the
  // people on foot are on their way.
  referenceStep: 56,
  seed: 1,
  figureCount: 6,
  own: 0,
  // Nobody swaps places, so that the picture always shows the same crews.
  createRandom: () => () => 0,

  /** Both go for the crate in front of them. The right team is a bit slower. */
  steer({ details }) {
    const yard = new CrateYard(details as ForkliftDetails);
    const { crews } = yard.details;
    return (pawns, step) => {
      const inputs: Input[] = pawns.map(() => idle);
      const state = yard.readState(pawns);
      crews.forEach(([driver = 0, lifter = 0, guard = 0], team) => {
        const forward = -sideOf(team);
        const car = pawns[driver];
        const thief = pawns[crews[1 - team]?.[0] ?? 0];
        const walker = pawns[guard];
        if (!car || !thief || !walker || step < team * 25) return;
        const fork = placeOn(car, rules.fork.ahead);
        const hasLoad = state.forks[team]?.load !== undefined;
        const isHome = fork.x * -forward > rules.zoneX + 0.4;
        const goalZ = team === 0 ? 0 : 1.55;
        const missing = goalZ - car.z;
        const isBelow = state.crates.some(
          ({ x, z }) => Math.hypot(x - fork.x, z - fork.z) < 0.4,
        );
        const x = hasLoad ? (isHome ? 0 : -forward) : isBelow ? 0 : forward;
        const z = hasLoad || Math.abs(missing) < 0.2 ? 0 : Math.sign(missing);
        inputs[driver] = { ...idle, x, z };
        const isLifting = hasLoad ? !isHome : isBelow;
        inputs[lifter] = { ...idle, z: isLifting ? -1 : 1 };
        const prey = placeOn(thief, rules.fork.ahead);
        const [toX, toZ] = [prey.x - walker.x, prey.z - walker.z];
        inputs[guard] = {
          ...idle,
          x: Math.abs(toX) > 1.2 ? Math.sign(toX) : 0,
          z: Math.abs(toZ) > 0.4 ? Math.sign(toZ) : 0,
        };
      });
      return inputs;
    };
  },
};
