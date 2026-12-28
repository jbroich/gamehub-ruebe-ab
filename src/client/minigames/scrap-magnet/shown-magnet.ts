import {
  type Drop,
  findMagnetHeight,
  type ScrapKind,
  scrapMagnet as rules,
  type Scrapyard,
} from "../../../shared/minigames/scrap-magnet.ts";
import { findJourneyStep } from "../journey.ts";
import type { Moment } from "../moment.ts";

type Clock = Pick<Moment, "step" | "seenStep" | "pawns">;

export interface ShownMagnet {
  readonly x: number;
  readonly z: number;
  /** Of its lower side. */
  readonly y: number;
  /**
   * How far it has fallen, from 0 for not at all to 1 for all the way. Stays at 1
   * until it is back up, because until then nobody can use it.
   */
  readonly danger: number;
  /** The latest drop, and how many steps ago somebody pressed the key for it. */
  readonly drop?: Drop;
  readonly age: number;
}

/** Whatever hung on the magnet flies onto the heap for so many steps. */
export const looseSteps = 14;

/** Which step somebody is shown in. */
export function findShownStep(
  position: number,
  own: number,
  { step, seenStep }: Pick<Moment, "step" | "seenStep">,
): number {
  return position === own ? step : seenStep;
}

/**
 * The magnet is where its operators see it, but it hits the ground when the own
 * figure is there. If it has somebody else on it, it waits for them.
 */
export function showMagnet(
  yard: Scrapyard,
  clock: Clock,
  own: number,
): ShownMagnet {
  const { step, seenStep, pawns } = clock;
  const isOperating = own >= 0 && yard.isOperator(own);
  const usual = isOperating ? step : seenStep;
  const drop = yard.findLatestDrop(step);
  const magnet = yard.findMagnet(pawns);
  if (!drop) return { ...magnet, danger: 0, age: Infinity };
  const lands = drop.step + rules.fall;
  const isOnIt = yard.findLatestCatch(own, step)?.step === lands;
  let shown = usual;
  if (!isOperating && own >= 0) {
    shown = findJourneyStep(
      { startsAt: drop.step, endsAt: lands, isFromOwn: false, isToOwn: true },
      clock,
    );
    if (shown > lands && !isOnIt) shown = Math.max(lands, seenStep);
  }
  const age = shown - drop.step;
  if (age < 0) return { ...magnet, danger: 0, age: Infinity };
  const isBusy = age < yard.reload;
  const isLocked = age < rules.fall + rules.hold;
  return {
    // Until it has let go of the ground, it is exactly where it fell.
    x: isLocked ? drop.x : magnet.x,
    z: isLocked ? drop.z : magnet.z,
    y: findMagnetHeight(age),
    danger: isBusy ? Math.min(1, age / rules.fall) : 0,
    drop,
    age,
  };
}

export interface Loot {
  readonly kind: ScrapKind;
  /** From the middle of the magnet. */
  readonly x: number;
  readonly z: number;
}

/**
 * The metal that hangs on the magnet: what was lying below it, and what the ones
 * carried whom it has fished.
 */
export function listLoot(
  yard: Scrapyard,
  { drop, age }: ShownMagnet,
): readonly Loot[] {
  const { fall, hold, lift } = rules;
  if (!drop || age < fall || age >= fall + hold + lift + looseSteps) return [];
  const lands = drop.step + fall;
  const before = yard.stateAt(lands - 1);
  const found = yard.listBelow(drop, before, lands);
  const lost = before.loads.flatMap((load, position) => {
    const isFished = yard.findLatestCatch(position, lands)?.step === lands;
    return isFished ? load : [];
  });
  return [
    ...found.map(({ kind, x, z }) => ({ kind, x: x - drop.x, z: z - drop.z })),
    // Nobody saw where exactly these were, so they form a ring.
    ...lost.map((kind, index) => ({
      kind,
      x: Math.cos(index * 2.4) * 0.6,
      z: Math.sin(index * 2.4) * 0.6,
    })),
  ];
}

/** Everything that lies around, as somebody sees it who runs there. */
export function listScrap(yard: Scrapyard, { step }: Pick<Moment, "step">) {
  return yard
    .stateAt(step)
    .scraps.map((scrap) => ({ ...scrap, age: step - scrap.comesAt }))
    .filter(({ age }) => age >= -arrivalSteps);
}

/** So long before it can be taken, a piece is already in the air. */
export const arrivalSteps = 12;
