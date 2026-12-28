import {
  createPipeBurstRules,
  findCellar,
  findTurn,
  placeAtPipe,
  readSwing,
  sideOf,
} from "../../../shared/minigames/pipe-burst.ts";
import { idle, type Input, type Pawn } from "../../../shared/movement.ts";
import type { Demo } from "../minigame.ts";

/** In meters. So far back, everybody goes for a run-up. */
const runUp = 2.2;
/** In steps, until they turn around again. */
const cycle = 40;

/**
 * The star rams the pipe over and fills the tank. Then the others do the same,
 * and the star learns what happens to whoever only watches.
 */
export const demo: Demo = {
  start(figureCount, own) {
    const star = Math.max(0, own);
    const [won = 0, lost = 0] = findLandings(figureCount, star);
    return {
      ...playBoth(figureCount, star),
      star,
      // Until everybody has landed somewhere.
      length: lost + 50,
      captions: [
        { from: 0, text: "Anlauf nehmen und das Rohr rammen!" },
        { from: won, text: "Drüber! Das Wasser läuft in euren Tank." },
        { from: won + 80, text: "Wer nicht dagegenhält …" },
        { from: lost, text: "… wird weggespült." },
      ],
    };
  },
};

function playBoth(figureCount: number, star: number) {
  const rules = createPipeBurstRules({ figureCount, random: () => 0 });
  const ownSide = sideOf(star, figureCount);
  const steer = (pawns: readonly Pawn[], step: number): Input[] => {
    const { count } = findTurn(rules.details, step);
    return pawns.map((_, position) => {
      const side = sideOf(position, figureCount);
      const isStrong = (side === ownSide) === (count === 0);
      if (!isStrong) {
        // Somebody has to resist, or it would look like no work at all.
        const isLazy = position === star || position % 2 === 1;
        return isLazy ? idle : press(pawns, position, 0);
      }
      const isBack = (step + position * 17) % cycle < 14;
      return press(pawns, position, isBack ? runUp : 0);
    });
  };
  return { rules, steer };
}

/** The captions have to know when the pipe lands on the one and the other side. */
function findLandings(figureCount: number, star: number): number[] {
  const { rules, steer } = playBoth(figureCount, star);
  const { landings } = rules.details;
  let { pawns } = rules;
  let known = landings;
  for (let step = 1; known.length < 2 && step < 600; step++) {
    pawns = rules.step(pawns, steer(pawns, step), step);
    known = rules.details.landings;
  }
  return known.map(({ step }) => step);
}

/** Runs to a place next to the pipe, or so many meters away from it. */
export function press(
  pawns: readonly Pawn[],
  position: number,
  distance: number,
): Input {
  const pawn = pawns[position];
  if (!pawn) return idle;
  const half = pawns.length / 2;
  const side = sideOf(position, pawns.length);
  const lever = 0.9 - (position % half) * (half > 2 ? 0.26 : 0.38);
  const cellar = findCellar(pawns.length);
  const swing = readSwing(pawns);
  // A bit into the pipe, so that nobody stops in front of it.
  const goal = placeAtPipe(swing, lever, side, cellar, distance || -0.8);
  const [x, z] = [goal.x - pawn.x, goal.z - pawn.z];
  const turn = (way: number) => (Math.abs(way) < 0.35 ? 0 : Math.sign(way));
  return { ...idle, x: turn(x), z: turn(z) };
}
