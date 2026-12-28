import {
  createMoleRules,
  findGateStep,
  type Gate,
  mole,
  type MoleDetails,
  type Side,
} from "../../../shared/minigames/mole.ts";
import { countSmallerTeam } from "../../../shared/minigames/teams.ts";
import { idle } from "../../../shared/movement.ts";
import { createRandom } from "../../../shared/random.ts";
import type { Demo } from "../minigame.ts";
import { readingSteps } from "./mole-watch.ts";

/** So long, everybody else needs until they follow the first one. */
const followSteps = 20;

/**
 * At the first gate, the star sees the crack, and all of them follow. At the
 * second one, somebody else is the first, and it was the wrong side.
 */
export const demo: Demo = {
  start(figureCount, own) {
    const star = Math.max(0, own);
    const everybody = Array.from({ length: figureCount }, (_, index) => index);
    // Never the star. Whoever watches might believe that it is them.
    const moles = everybody
      .filter((position) => position !== star)
      .slice(-countSmallerTeam(figureCount));
    const [liar = 0] = moles;
    const crackFor = (viewer: number, rotten: Side): Gate => ({
      rotten,
      cracks: everybody.map((position) => (position === viewer ? rotten : 0)),
    });
    const rules = createMoleRules(
      { figureCount, random: createRandom(1) },
      { moles, gates: [crackFor(star, -1), crackFor(liar, 1)], mostCrashes: 1 },
    );
    const [first, second] = [findGateStep(0), findGateStep(1)];
    return {
      rules,
      star,
      steer(pawns, step) {
        const { accusingAt = Infinity } = rules.details as MoleDetails;
        if (step >= accusingAt) {
          // One after the other points at whoever began it.
          return pawns.map((_, position) => {
            const target = position === liar ? star : liar;
            const since = step - accusingAt - 9 * position;
            const isPress = since % 12 < 4;
            const isDone = pawns[position]?.ride?.marks[1] === target;
            const isEarly = since < 0;
            return isDone || isEarly || !isPress ? idle : { ...idle, x: 1 };
          });
        }
        if (step < readingSteps) {
          // The card is there anyway, but everybody should find the key for it.
          const isHeld = step > 12 && step < 48;
          return pawns.map((_, position) =>
            position === star && isHeld ? { ...idle, z: -1 } : idle,
          );
        }
        const leader = step < first + mole.haltSteps ? star : liar;
        const from =
          step < first + mole.haltSteps
            ? readingSteps + 26
            : first + mole.haltSteps + 14;
        return pawns.map((_, position) => {
          const startsAt = from + (position === leader ? 0 : followSteps);
          return step >= startsAt && step < second ? { ...idle, x: 1 } : idle;
        });
      },
      length: 418,
      captions: [
        { from: 0, text: "Bist du ehrlich? Oder der Maulwurf?" },
        { from: readingSteps, text: "Rot ist morsch. Das siehst nur du" },
        {
          from: readingSteps + 44,
          text: "Du ziehst nach rechts, alle folgen dir",
        },
        {
          from: first + mole.haltSteps + 6,
          text: "Jetzt weiß es ein anderer. Oder lügt er?",
        },
        { from: second + 24, text: "Nach 3 Krachern zeigt jeder auf einen" },
      ],
    };
  },
};
