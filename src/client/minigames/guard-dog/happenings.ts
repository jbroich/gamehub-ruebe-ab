import { guardDog, type Yard } from "../../../shared/minigames/guard-dog.ts";
import type { Happening } from "../minigame.ts";
import type { Moment } from "../moment.ts";

/**
 * Pages know at once what happens to a pawn, but only the server counts. So
 * whoever has filled a barrow is told together with their points.
 */
export function createHappeningFinder(
  yard: Yard,
): (moment: Moment, before: Moment) => readonly Happening[] {
  let { stolen } = yard;
  let { bites } = yard.details;
  let arrived: number[] = [];

  return ({ pawns, phase }, before) => {
    const happenings: Happening[] = [];
    pawns.forEach((pawn, position) => {
      const last = before.pawns[position];
      if (!last) return;
      const isHit = pawn.staggerSteps > last.staggerSteps + 1;
      if (yard.isDog(position)) {
        // The chain was shorter than the dog thought.
        if (isHit) happenings.push({ kind: "HIT", position, text: "Ruck!" });
        return;
      }
      const [loot, had] = [pawn.loot ?? 0, last.loot ?? 0];
      if (isHit) {
        const isBitten = pawn.staggerSteps > guardDog.tripSteps;
        const text = isBitten ? "Happs!" : "Hoppla";
        happenings.push({ kind: had > 0 ? "LOSE" : "HIT", position, text });
      } else if (loot > had) {
        happenings.push({ kind: "TAKE", position, text: `${loot}x Wurst` });
      } else if (loot < had) arrived.push(position);
    });
    const { details } = yard;
    details.bites.forEach((count, dog) => {
      if (count <= (bites[dog] ?? 0)) return;
      happenings.push({ kind: "BRING", position: dog });
    });
    bites = details.bites;
    if (yard.stolen > stolen) {
      for (const position of arrived) {
        happenings.push({ kind: "BRING", position });
      }
      arrived = [];
    }
    stolen = yard.stolen;
    return phase === "PLAYING" ? happenings : [];
  };
}
