import {
  countGuards,
  createFloodlightRules,
  findYard,
  isGuard,
  readBeam,
  readThief,
  type Spot,
} from "../../../shared/minigames/floodlight.ts";
import { idle, type Pawn } from "../../../shared/movement.ts";
import type { Demo } from "../minigame.ts";
import { steerTo } from "../steer-to.ts";

/** By then, everybody has brought one crate home. */
const huntBegins = 136;
/** Where the unlucky one runs into the light. */
const ambushZ = -0.7;

export const floodlightDemo: Demo = {
  start(figureCount, own) {
    const rules = createFloodlightRules({ figureCount, random: () => 0 });
    const { piles, containers, safeZ } = findYard(figureCount);
    const guardCount = countGuards(figureCount);
    const star = own >= 0 ? own : guardCount;
    const isGuarding = isGuard(star, figureCount);
    // The second light hangs on the other side, so it hunts over there.
    const lastPile = piles.length - 1;
    const victim = isGuarding
      ? guardCount + (star === 0 ? 0 : figureCount - guardCount - 1)
      : star;
    const isOnTheRight = victim - guardCount > lastPile / 2;
    const hunter = isGuarding ? star : isOnTheRight ? guardCount - 1 : 0;
    /** Between the ways of the thieves. */
    const waitingPlaces: readonly Spot[] =
      guardCount === 1
        ? [{ x: 1.9, z: -0.4 }]
        : [
            { x: 0, z: 0 },
            { x: 4.75, z: -0.4 },
          ];
    /** Everybody has a pile of their own, and nobody is in the way. */
    const findPile = (position: number): Spot =>
      piles[Math.min(lastPile, position - guardCount)] ?? { x: 0, z: 0 };

    const steerThief = (position: number, pawn: Pawn, step: number) => {
      const { hasLoot, liftSteps } = readThief(pawn);
      if (step < 12) return idle;
      const pile = findPile(position);
      const container = containers.find(
        ({ x, halfWidth }) => Math.abs(x - pile.x) < halfWidth + 0.5,
      );
      // The way past the container that is in front of the pile.
      const side = Math.sign(pile.x - (container?.x ?? 0));
      // With five figures, two of them share the last pile.
      const isSecond = position - guardCount > lastPile;
      const wayX = container
        ? container.x + side * (container.halfWidth + (isSecond ? 1.35 : 0.55))
        : pile.x;
      const isDone = step > huntBegins && !hasLoot;
      const isUnlucky = position === victim && rules.details.caught === 0;
      if (isDone && isUnlucky) return steerTo(pawn, { x: wayX, z: ambushZ });
      if (hasLoot || isDone) {
        const isAside = pawn.z > safeZ - 1 || Math.abs(pawn.x - wayX) < 0.3;
        const z = isAside ? safeZ + 0.6 : pawn.z;
        // Nobody waits in the way of the unlucky one.
        const aside = isDone && position !== victim ? side * 1.1 : 0;
        return steerTo(pawn, { x: wayX - aside, z });
      }
      if (liftSteps > 2) return idle;
      const isPast = pawn.z < (container?.z ?? 0) - 1;
      return steerTo(pawn, isPast ? pile : { x: wayX, z: pile.z });
    };

    return {
      rules,
      star,
      length: 242,
      captions: isGuarding
        ? [
            { from: 0, text: "Die Diebe holen Kisten" },
            { from: huntBegins - 12, text: "Halte dein Licht auf einen" },
            { from: 194, text: "Ring voll: erwischt!" },
          ]
        : [
            { from: 0, text: "Hol dir hinten eine Kiste" },
            { from: 78, text: "Bring sie nach vorn auf die Straße" },
            { from: huntBegins, text: "Bleib nicht im Licht" },
            { from: 194, text: "Ring voll: erwischt!" },
          ],
      steer: (pawns, step) =>
        pawns.map((pawn, position) => {
          if (position >= guardCount) return steerThief(position, pawn, step);
          const target = pawns[victim];
          const isHunting =
            position === hunter && step > huntBegins && target !== undefined;
          const place = isHunting
            ? { x: target.x, z: ambushZ }
            : (waitingPlaces[position] ?? { x: 0, z: 0 });
          return steerTo(readBeam(pawn), place, 0.35);
        }),
    };
  },
};
