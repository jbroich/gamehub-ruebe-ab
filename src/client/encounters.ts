import { hasFallen, type Pawn } from "../shared/movement.ts";
import {
  noOffset,
  type Offset,
  offsetBetween,
  settleOffset,
} from "./offset.ts";

/** After a stagger, it takes so many steps until somebody has come to rest. */
const restSteps = 5;
/** Nobody gets this far by accident, so the pawn was put somewhere else. */
const largestOffset = 6;

interface Encounter {
  /** Until the others have been shown up to this step, it is not over. */
  until: number;
  /** Shown at the moment of the own pawn, and not in the past. */
  isPresent: boolean;
  offset: Offset;
}

/** What a page expects to be the case at the moment of its own pawn. */
export interface Present {
  readonly own: number;
  readonly step: number;
  readonly pawns: readonly Pawn[];
}

/**
 * The others are shown in the past, the own pawn is not. If one of them shoves
 * the other, both have to be seen at the same moment, or somebody flies away
 * before a hand has touched them. So as long as a shove between them lasts, the
 * other one is shown at the moment of the own pawn, too.
 */
export class Encounters {
  readonly #encounters = new Map<number, Encounter>();

  /** @param seenStep Up to which step the others are shown. */
  update({ own, step, pawns }: Present, seenStep: number): void {
    const me = pawns[own];
    if (!me) return;
    pawns.forEach((pawn, position) => {
      if (position === own) return;
      const isVictim = pawn.shovedBy === own;
      const { staggerSteps } = isVictim ? pawn : me;
      const encounter = this.#encounters.get(position);
      if (isVictim || me.shovedBy === position) {
        const until = step + staggerSteps + restSteps;
        if (encounter) encounter.until = until;
        else this.#begin(position, until);
      } else if (encounter && step + restSteps < encounter.until) {
        // The page guessed a hit, but the server knows better.
        encounter.until = 0;
      }
    });
    for (const encounter of this.#encounters.values()) {
      encounter.isPresent = seenStep < encounter.until;
    }
  }

  /**
   * Has to be called around everything that changes who is shown at which
   * moment, or where that is, so that nobody jumps because of it.
   */
  smooth(showAll: () => readonly Pawn[], change: () => void): void {
    const before = showAll();
    change();
    if (this.#encounters.size === 0) return;
    const after = showAll();
    for (const [position, encounter] of this.#encounters) {
      const [from, to] = [before[position], after[position]];
      if (!from || !to || hasFallen(from) || hasFallen(to)) continue;
      const jump = offsetBetween(from, to);
      const { offset } = encounter;
      const [x, y, z] = [
        offset.x + jump.x,
        offset.y + jump.y,
        offset.z + jump.z,
      ];
      const isTooFar = Math.hypot(x, y, z) > largestOffset;
      encounter.offset = isTooFar ? noOffset : { x, y, z };
    }
  }

  settle(elapsedMs: number, pawns: readonly Pawn[]): void {
    for (const [position, encounter] of this.#encounters) {
      // A blow has to land where everybody sees it.
      if (encounter.isPresent && pawns[position]?.stopSteps) continue;
      encounter.offset = settleOffset(encounter.offset, elapsedMs);
      const { isPresent, offset } = encounter;
      if (!isPresent && offset === noOffset) this.#encounters.delete(position);
    }
  }

  /** @param present Undefined if the page does not know it. */
  show(position: number, past: Pawn, present: Pawn | undefined): Pawn {
    const encounter = this.#encounters.get(position);
    if (!encounter) return past;
    const { isPresent, offset } = encounter;
    const pawn = isPresent && present ? present : past;
    const y = pawn.y + offset.y;
    return {
      ...pawn,
      x: pawn.x + offset.x,
      // A correction must not look as if the pawn fell off.
      y: hasFallen(pawn) ? y : Math.max(0, y),
      z: pawn.z + offset.z,
    };
  }

  #begin(position: number, until: number): void {
    const encounter = { until, isPresent: false, offset: noOffset };
    this.#encounters.set(position, encounter);
  }
}
