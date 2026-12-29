import { observeFrom } from "../../../src/server/minigames/observation.ts";
import type { UndercoverRules } from "../../../src/shared/minigames/undercover.ts";
import {
  findDirection,
  Stroller,
} from "../../../src/shared/minigames/stroller.ts";
import { createGround } from "../../../src/shared/minigames/undercover.ts";
import { idle } from "../../../src/shared/movement.ts";
import { createRandom } from "../../../src/shared/random.ts";
import type { Example } from "./example.ts";

/** From this step on, two of them go after somebody. */
const strikes = 96;

export const undercover: Example = {
  // Everybody has to stand still, one was found, and another one has just hit a
  // real potato.
  referenceStep: 188,
  seed: 2,
  figureCount: 4,
  own: 1,
  createRandom,

  steer(rules) {
    const { figureCount } = (rules as UndercoverRules).details;
    const secrets = Array.from({ length: figureCount }, (_, position) =>
      observeFrom(rules as UndercoverRules, position),
    );
    const covers = secrets.map(
      (_, position) =>
        new Stroller(createRandom(position + 3), createGround(figureCount)),
    );
    return (pawns, step) => {
      const bodies = pawns.slice(figureCount);
      return secrets.map((observe, position) => {
        const { body } = observe().privateDetails;
        const me = bodies[body];
        const isHunting = position < 2 && step > strikes;
        if (!me || !isHunting) {
          const way = covers[position]?.steer(bodies, body, step, undefined);
          return { ...idle, ...way };
        }
        const prey = secrets[position + 2]?.().privateDetails.body ?? 0;
        const place = bodies[position === 0 ? prey : (body + 5) % 18];
        const isClose =
          place && Math.hypot(place.x - me.x, place.z - me.z) < 1.4;
        if (!place || isClose) return { ...idle, jump: step % 20 === 0 };
        return { ...idle, ...findDirection(me, place) };
      });
    };
  },
};
