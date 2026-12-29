import type {
  SausageRopeDetails,
  Swing,
} from "../src/shared/minigames/sausage-rope.ts";
import { idle } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import type { Trick } from "./play-with-bots.ts";

/** So late, somebody does something about what they see. 0.3 seconds or so. */
const reactions = [8, 11.5] as const;
/** So long before a chain is on the ground, it is time to jump. */
const lead = 8;

/**
 * Somebody who has found the beat: jumps when the chain should be there by the
 * pace of the last sweeps, unless they have seen in time that it is not coming.
 * Now and then, their finger is simply somewhere else.
 */
export function createRopePerson(seed: number): Trick {
  return (rules) => {
    const random = createRandom(17 * seed + 3);
    const jumped = new Set<Swing["from"]>();
    let holdUntil = 0;
    let error = 0;
    let reaction = 9;
    return (_, step) => {
      if (step < holdUntil) return { ...idle, jump: true };
      const { swings } = rules.details as SausageRopeDetails;
      for (const { from, topAt, fall, isFirst, rests } of swings) {
        if (rests || jumped.has(from)) continue;
        const seen = step - reaction;
        const hasSeenIt = fall && (fall.from === topAt || seen >= fall.from);
        if (!hasSeenIt && (seen > topAt || isFirst)) continue;
        const sweepsAt = hasSeenIt ? fall.to : 2 * topAt - from;
        if (step < sweepsAt - lead + error || step > sweepsAt + 6) continue;
        jumped.add(from);
        error = 3 * (random() + random() - 1) * 1.6;
        if (random() < 0.05) error += random() < 0.5 ? -11 : 11;
        const [fast, slow] = reactions;
        reaction = fast + (slow - fast) * random();
        holdUntil = step + 3;
        return { ...idle, jump: true };
      }
      return idle;
    };
  };
}
