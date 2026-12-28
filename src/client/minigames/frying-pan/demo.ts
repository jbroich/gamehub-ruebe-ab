import { findDistance, type Place } from "../../../shared/minigames/circle.ts";
import {
  createFryingPanRules,
  type Spot,
  waves,
} from "../../../shared/minigames/frying-pan.ts";
import { hasFallen, idle, type Pawn } from "../../../shared/movement.ts";
import { createRandom } from "../../../shared/random.ts";
import type { Demo } from "../minigame.ts";

const seed = 33;
/** The second time, the star sets off when it is already too late. */
const lateWave = 1;
const lateSteps = 30;
/** Then it wants the place of somebody else, right before it glows. */
const shoveSteps = 12;

/** Safe, too late, safe again, while somebody else learns nothing at all. */
export const fryingPanDemo: Demo = {
  start(figureCount, own) {
    const rules = createFryingPanRules({
      figureCount,
      random: createRandom(seed),
    });
    const star = Math.max(0, own);
    /** Stays where it is until it is done. */
    const dreamer = (star + 1) % figureCount;
    const [, late, last] = waves;
    if (!late || !last) throw new Error("There are not enough waves");

    return {
      rules,
      star,
      // Until the dreamer is on the plate.
      length: last.glowsAt + 62,
      captions: [
        { from: 0, text: "Gleich glüht alles. Nur Blau bleibt kühl." },
        {
          from: late.from,
          text: "Wer schubst, rutscht selbst zurück. Autsch!",
        },
        { from: last.from, text: "Beim dritten Mal bist du durch." },
      ],
      steer(pawns, step) {
        const wave = waves.findLast(({ from }) => step >= from);
        const isLate =
          wave?.number === lateWave && step < wave.glowsAt - lateSteps;
        const places = rules.pan
          .spotsAt(step)
          .toSorted(
            (one, other) =>
              findDistance(one, pawns[star] as Pawn) -
              findDistance(other, pawns[star] as Pawn),
          )
          .flatMap(findPlaces);
        return pawns.map((pawn, position) => {
          const isWaiting = position === star && isLate;
          if (position === dreamer || isWaiting || hasFallen(pawn)) return idle;
          // The star may choose, and the others take what is left.
          const rank = (position - star + figureCount) % figureCount;
          const place = places[Math.max(0, rank - 1)];
          if (!place) return idle;
          const walk = walkTo(place, pawn);
          if (position !== star || wave?.number !== lateWave) return walk;
          // Everything is taken, so it makes some room.
          const [victim] = pawns
            .filter((other) => other !== pawn && !hasFallen(other))
            .toSorted(
              (one, other) =>
                findDistance(one, pawn) - findDistance(other, pawn),
            );
          const isTime =
            step >= wave.glowsAt - shoveSteps && step < wave.glowsAt;
          if (!victim || !isTime) return walk;
          return { ...walkTo(victim, pawn), shove: true };
        });
      },
    };
  },
};

/** One for everybody who fits in, so that they do not push each other. */
function findPlaces({ x, z, room }: Spot): Place[] {
  const reach = room === 1 ? 0 : 0.52 / Math.sin(Math.PI / room);
  return Array.from({ length: room }, (_, index) => {
    const angle = (2 * Math.PI * index) / room;
    return { x: x + Math.cos(angle) * reach, z: z + Math.sin(angle) * reach };
  });
}

function walkTo(goal: Place, me: Pawn) {
  const direction = (missing: number) =>
    Math.abs(missing) < 0.1 ? 0 : Math.sign(missing);
  return {
    ...idle,
    x: direction(goal.x - me.x),
    z: direction(goal.z - me.z),
  };
}
