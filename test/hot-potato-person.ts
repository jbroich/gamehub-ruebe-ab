import {
  findPotatoOf,
  type HotPotatoDetails,
} from "../src/shared/minigames/hot-potato.ts";
import { idle, type Input, type Pawn } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import type { Trick } from "./play-with-bots.ts";

/** So late, somebody does something about what they see. 0.3 seconds. */
const reaction = 9;

/**
 * Somebody who has understood the game and nothing more: straight away from the
 * potato, straight towards the closest one with it, and now and then a wrong key.
 */
export function createPotatoPerson(position: number, seed: number): Trick {
  return (rules) => {
    const random = createRandom(31 * seed + 7);
    const memory: (readonly Pawn[])[] = [];
    let wish: Input = idle;
    let until = 0;

    function decide(me: Pawn, seen: readonly Pawn[], step: number): Input {
      const details = rules.details as HotPotatoDetails;
      const has = (index: number) =>
        findPotatoOf(details, index, step) !== undefined;
      const wayTo = ({ x, z }: Pawn) => Math.hypot(x - me.x, z - me.z);
      const [closest] = seen
        .filter(
          (_, index) => index !== position && has(index) !== has(position),
        )
        .toSorted((one, other) => wayTo(one) - wayTo(other));
      if (!closest) return idle;
      const distance = wayTo(closest);
      const isHunting = has(position);
      if (!isHunting && distance > 4) return idle;
      let [x, z] = [closest.x - me.x, closest.z - me.z];
      if (!isHunting) {
        [x, z] = [-x, -z];
        // Along a wall instead of into it.
        if (Math.abs(me.x) > 5 && x * me.x > 0) [x, z] = [0, z || 1];
        if (Math.abs(me.z) > 2.9 && z * me.z > 0) [x, z] = [x || 1, 0];
      }
      if (random() < 0.08) [x, z] = [z, -x];
      const length = Math.hypot(x, z) || 1;
      const key = (value: number) =>
        Math.abs(value) < 0.38 * length ? 0 : Math.sign(value);
      const shove = isHunting && distance < 1.6;
      return { ...idle, x: key(x), z: key(z), shove };
    }

    return (pawns, step) => {
      memory.push(pawns);
      if (memory.length > reaction) memory.shift();
      const me = pawns[position];
      const seen = memory[0];
      if (!me || !seen) return idle;
      if (step >= until) {
        until = step + 5 + Math.floor(4 * random());
        wish = decide(me, seen, step);
      }
      return wish;
    };
  };
}
