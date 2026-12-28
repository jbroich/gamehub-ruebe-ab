import {
  barrelHockey as numbers,
  createBarrelHockeyRules,
  countBarrels,
  readBarrel,
} from "../../../shared/minigames/barrel-hockey.ts";
import { idle, type Input, type Pawn } from "../../../shared/movement.ts";
import type { Demo } from "../minigame.ts";

interface Place {
  readonly x: number;
  readonly z: number;
}

/** So far behind the barrel, somebody waits until it is time. */
const runUp = 1.35;
const firstKick = 74;
/** The next barrel comes after a goal, and then the others are faster. */
const secondKick = 214;
/** From then on, the star runs back to stop the second one. */
const wayBack = 130;

/** One barrel goes in for the star, and the next one goes right over them. */
export const barrelHockeyDemo: Demo = {
  start(figureCount, own) {
    const star = Math.max(0, own);
    // Every barrel comes down crosswise.
    const rules = createBarrelHockeyRules({ figureCount, random: () => 0.02 });
    const { rink } = rules;
    const team = rink.teamOf(star);
    const ahead = team === 0 ? 1 : -1;
    // If there are two barrels, the other one has to wait.
    const hasTwo = countBarrels(figureCount) > 1;
    const row = hasTwo ? -numbers.dropRow : 0;
    // It goes a bit to the other side of whoever shoves it: to the middle.
    const beside = hasTwo ? -0.25 : 0.1;
    const everybody = Array.from({ length: figureCount }, (_, index) => index);
    const rival = everybody.find((position) => rink.teamOf(position) !== team);
    const extras = everybody.filter(
      (position) => position !== star && position !== rival,
    );

    function findGoal(position: number, barrel: Place, step: number): Place {
      if (position === star) {
        if (step < wayBack) return { x: -ahead * runUp, z: row + beside };
        return { x: -ahead * 3.6, z: row };
      }
      if (position === rival) {
        const isTheirs = step > wayBack;
        return isTheirs
          ? { x: barrel.x + ahead * runUp, z: row + beside }
          : { x: ahead * 3.4, z: hasTwo ? 0.4 : -2.2 };
      }
      // Everybody else makes room for the two of them.
      const side = rink.teamOf(position) === team ? -ahead : ahead;
      const place = extras.indexOf(position);
      if (hasTwo) return { x: side * (3 + place * 0.8), z: 3 };
      return { x: side * 3.8, z: (place === 0 ? -1 : 1) * 2.5 };
    }

    return {
      rules,
      star,
      steer: (pawns, step) =>
        pawns.map((me, position): Input => {
          const barrel = readBarrel(pawns);
          const isKicking =
            (position === star && step >= firstKick && step < firstKick + 8) ||
            (position === rival && step >= secondKick && step < secondKick + 8);
          if (isKicking) {
            const x = position === star ? ahead : -ahead;
            const isFirst = step === firstKick || step === secondKick;
            return { ...idle, x, shove: isFirst };
          }
          return walkTo(me, findGoal(position, barrel, step));
        }),
      length: secondKick + 62,
      captions: [
        { from: 0, text: "Stell dich hinter das Fass" },
        { from: firstKick - 12, text: "Schubs es ins Tor der anderen" },
        { from: wayBack, text: "Ein Punkt! Schon kommt das nächste" },
        { from: secondKick - 12, text: "Wer im Weg steht, wird plattgewalzt" },
      ],
    };
  },
};

/** With nothing but the eight directions that keys know. */
function walkTo({ x, z }: Pawn, goal: Place): Input {
  const way = { x: goal.x - x, z: goal.z - z };
  const distance = Math.hypot(way.x, way.z);
  if (distance < 0.2) return idle;
  return {
    ...idle,
    x: Math.round(way.x / distance) + 0,
    z: Math.round(way.z / distance) + 0,
  };
}
