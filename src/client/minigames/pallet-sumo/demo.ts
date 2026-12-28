import { createPalletSumoRules } from "../../../shared/minigames/pallet-sumo.ts";
import {
  hasFallen,
  idle,
  type Input,
  type Pawn,
} from "../../../shared/movement.ts";
import { createRandom } from "../../../shared/random.ts";
import type { Demo } from "../minigame.ts";

/** A bit less than a shove reaches. */
const shoveRange = 1.6;
const closeRange = 1.3;
/** From here on, the other one wants to have revenge. */
const revengeRange = 1.9;
/** So long after the takeoff, a jump is higher than any shove. */
const emptyShove = 6;
/** From when on something happens, so that everybody has read why. */
const attackFrom = 22;
const revengeFrom = 120;
const finishFrom = 160;

export const palletSumoDemo: Demo = {
  /** Whoever stands on the right wants to see how it is done from there. */
  start(figureCount, own) {
    const star = own === 1 ? 1 : 0;
    const other = 1 - star;
    const rules = createPalletSumoRules({
      figureCount,
      random: createRandom(3),
    });
    let hasReturned = false;
    /** When the star jumped, and with that when the other one shoves. */
    let jumpedAt: number | undefined;

    /**
     * Shifts from one foot to the other, as everybody does who waits. Only the
     * other one: every key of the star has to mean something.
     */
    const fidget = (step: number): Input => {
      const beat = step % 24;
      return { ...idle, z: beat < 3 ? 1 : beat >= 12 && beat < 15 ? -1 : 0 };
    };

    function steerBoth(me: Pawn, rival: Pawn, step: number): [Input, Input] {
      const x = rival.x - me.x;
      const distance = Math.hypot(x, rival.z - me.z);
      // Closer than that, there would be no room to stop before the water.
      const attack = {
        ...idle,
        x: distance > closeRange ? Math.sign(x) : 0,
        shove: distance < shoveRange && me.shoveCoolDownSteps === 0,
      };
      if (hasFallen(rival)) {
        // Back to the middle, where most of the planks are.
        const isAway = Math.abs(me.x) > 0.4;
        return [isAway ? { ...idle, x: -Math.sign(me.x) } : idle, idle];
      }
      if (!hasReturned) {
        return step < attackFrom ? [idle, fidget(step)] : [attack, idle];
      }
      if (step < revengeFrom) return [idle, rival.y > 0 ? idle : fidget(step)];
      const revenge = { ...idle, x: -Math.sign(x) };
      if (jumpedAt === undefined) {
        const isDue = distance < revengeRange;
        if (isDue) jumpedAt = step;
        return [{ ...idle, jump: isDue }, isDue ? idle : revenge];
      }
      if (step >= finishFrom) return [attack, idle];
      const shove = step - jumpedAt === emptyShove;
      return [idle, shove ? { ...revenge, shove } : idle];
    }

    return {
      rules,
      star,
      length: 270,
      captions: [
        { from: 0, text: "Schubs die Konkurrenz ins Wasser" },
        { from: 74, text: "Einmal fischt der Kran dich raus" },
        { from: revengeFrom, text: "Spring, dann geht der Schubs ins Leere" },
        { from: finishFrom + 4, text: "Zweimal baden, und es ist vorbei" },
      ],
      steer(pawns, step) {
        const me = pawns[star];
        const rival = pawns[other];
        if (!me || !rival) return [];
        hasReturned ||= step > 1 && rival.y > 2;
        const inputs = steerBoth(me, rival, step);
        return star === 0 ? inputs : inputs.toReversed();
      },
    };
  },
};
