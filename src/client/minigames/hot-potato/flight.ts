import {
  findPass,
  hasBurst,
  hotPotato,
  landsAt,
  type Potato,
} from "../../../shared/minigames/hot-potato.ts";

/** So long, it flies from one pair of hands to the next one. */
const tossSteps = 6;

/** Where a potato is, as everybody sees it. */
export type PotatoPlace =
  /** On its way to somebody, from 0 to 1. Without `from`, out of the fire. */
  | {
      readonly kind: "FLYING";
      readonly to: number;
      readonly from?: number;
      readonly share: number;
    }
  | { readonly kind: "HELD"; readonly by: number }
  | { readonly kind: "GONE" };

export function findPotatoPlace(potato: Potato, step: number): PotatoPlace {
  const { spitAt, passes } = potato;
  if (step < spitAt || hasBurst(potato, step)) return { kind: "GONE" };
  const landing = landsAt(potato);
  const [first] = passes;
  if (step < landing) {
    const share = (step - spitAt) / (landing - spitAt);
    return first ? { kind: "FLYING", to: first.to, share } : { kind: "GONE" };
  }
  const pass = findPass(potato, step);
  if (!pass) return { kind: "GONE" };
  const share = (step - pass.step) / tossSteps;
  if (pass.from === undefined || share >= 1)
    return { kind: "HELD", by: pass.to };
  return { kind: "FLYING", from: pass.from, to: pass.to, share };
}

/**
 * How often the potato hisses, in beats since it was caught. They get closer and
 * closer, in the picture as well as in the sound. Once it is as hot as it gets,
 * the rhythm stays the same, so nobody can count when it bursts.
 */
export function countBeats(potato: Potato, step: number): number {
  const age = Math.max(0, step - landsAt(potato));
  const { leastBurnSteps } = hotPotato;
  const [slow, fast] = [1 / 26, 1 / 7];
  const early = Math.min(age, leastBurnSteps);
  const gain = (fast - slow) / leastBurnSteps;
  return early * slow + (gain * early * early) / 2 + (age - early) * fast;
}

/** Whoever the next one flies to, before it has landed. */
export function findAddressee(
  potato: Potato,
  step: number,
): number | undefined {
  const isComing = step >= potato.spitAt && step < landsAt(potato);
  return isComing ? potato.passes[0]?.to : undefined;
}
