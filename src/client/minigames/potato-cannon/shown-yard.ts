import {
  blendPlaces,
  type Place,
  predictPath,
} from "../../../shared/minigames/loose-things.ts";
import {
  type Impact,
  potatoCannon as rules,
  type Shot,
  type Yard,
} from "../../../shared/minigames/potato-cannon.ts";
import { type Pawn, stepsPerSecond } from "../../../shared/movement.ts";
import { findJourneyStep } from "../journey.ts";
import type { Happening, ScenePlace } from "../minigame.ts";
import type { Moment } from "../moment.ts";

/** Within this distance of its way, a potato is about the own figure, */
const nearWay = 1.4;
/** and from here on, it is about somebody else. */
const farWay = 3.2;
/** So long, the way of an own shot takes until it is where the others are. */
const catchUpSteps = 0.5 * stepsPerSecond;

export interface ShownPotato extends Place {
  readonly id: string;
  /** Since it left the barrel, in steps. */
  readonly age: number;
}

/** Everything in the yard as this page has to show it. */
export interface ShownYard {
  readonly potatoes: readonly ShownPotato[];
  /** How many crates lie on top of each other, in the order of the covers. */
  readonly crates: readonly number[];
  /** What was hit a moment ago, and how many steps ago that was. */
  readonly impacts: readonly (Impact & { readonly age: number })[];
}

type Clock = Pick<Moment, "step" | "seenStep" | "pawns">;

/**
 * Potatoes come from the past, where the others are, and hit the own figure in
 * the present. A potato that flies far away from it stays in the past, so that
 * it hits the others where they are shown.
 */
function findPotatoStep(
  yard: Yard,
  shot: Shot,
  { step, seenStep, pawns }: Clock,
  own: number,
): number {
  const startsAt = shot.step + rules.fuse;
  const isFromOwn = shot.position === own;
  const usual = findJourneyStep(
    {
      startsAt,
      endsAt: startsAt + catchUpSteps,
      isFromOwn,
      isToOwn: false,
    },
    { step, seenStep },
  );
  const pawn = pawns[own];
  if (!pawn || yard.isGunner(own)) return usual;
  const near = findNearness(yard, shot, pawn);
  if (near.share === 0) return usual;
  const toOwn = findJourneyStep(
    {
      startsAt,
      endsAt: startsAt + near.steps,
      isFromOwn: false,
      isToOwn: true,
    },
    { step, seenStep },
  );
  return usual + (toOwn - usual) * near.share;
}

/** How much a shot is about somebody, and how long it takes to get there. */
function findNearness(
  yard: Yard,
  shot: Shot,
  pawn: Pawn,
): { share: number; steps: number } {
  const { position, directionX, directionZ } = shot;
  const pivot = yard.pivotOf(position);
  const [wayX, wayZ] = [pawn.x - pivot.x, pawn.z - pivot.z];
  const besides = Math.abs(directionX * wayZ - directionZ * wayX);
  const share = (farWay - besides) / (farWay - nearWay);
  if (share <= 0) return { share: 0, steps: 1 };
  // It gets slower on the way, so only its path tells how long it takes.
  const path = predictPath(yard.launch(shot), rules.potato, rules.potatoLife);
  const steps = path.findIndex(({ x }) => x <= pawn.x);
  return {
    share: Math.min(1, share),
    steps: steps < 0 ? rules.potatoLife : Math.max(1, steps),
  };
}

export function showYard(yard: Yard, clock: Clock, own: number): ShownYard {
  const { step, seenStep } = clock;
  const oldest = seenStep - rules.potatoLife - 2 * stepsPerSecond;
  /** Which step belongs to each potato. */
  const steps = new Map<string, number>();
  const potatoes: ShownPotato[] = [];
  for (const shot of yard.shotsUntil(step)) {
    if (shot.step < oldest) continue;
    const { id } = yard.launch(shot);
    const shown = findPotatoStep(yard, shot, clock, own);
    steps.set(id, shown);
    const potato = findPotato(yard, id, shown);
    if (potato) potatoes.push(potato);
  }
  const present = yard.stateAt(step);
  const crates = [...present.crates];
  const impacts = present.impacts.flatMap((impact) => {
    const age = (steps.get(impact.id) ?? step) - impact.step;
    if (age >= 0) return [{ ...impact, age }];
    // On this page, the potato has not arrived yet.
    if (impact.cover !== undefined) {
      crates[impact.cover] = (crates[impact.cover] ?? 0) + 1;
    }
    return [];
  });
  return { potatoes, crates, impacts };
}

function findPotato(
  yard: Yard,
  id: string,
  step: number,
): ShownPotato | undefined {
  const find = (at: number) =>
    yard.stateAt(at).potatoes.find((potato) => potato.id === id);
  const before = find(Math.floor(step));
  if (!before) return undefined;
  const after = find(Math.ceil(step)) ?? before;
  const share = step - Math.floor(step);
  return {
    id,
    age: before.age + share,
    ...blendPlaces(before, after, share),
  };
}

/** Which step somebody is shown in. */
export function findShownStep(
  position: number,
  own: number,
  { step, seenStep }: Pick<Moment, "step" | "seenStep">,
): number {
  return position === own ? step : seenStep;
}

/** How much of the fuse is left, from 1 to 0. Undefined if it does not burn. */
export function findFuse(yard: Yard, pawn: Pawn): number | undefined {
  const burnt = yard.reload - pawn.shoveCoolDownSteps;
  const isBurning = pawn.shoveCoolDownSteps > 0 && burnt < rules.fuse;
  return isBurning ? 1 - burnt / rules.fuse : undefined;
}

/** How far a shot would get now, until something is in its way. */
export function findAimLength(
  yard: Yard,
  pawn: Pawn,
  position: number,
  crates: readonly number[],
): number {
  const pivot = yard.pivotOf(position);
  const { halfWidth, halfDepth } = rules.cover;
  // As far as the end of the yard, or less.
  let length = (pivot.x - rules.left) / Math.max(0.2, -pawn.facingX);
  const side = rules.halfDepth + 0.4;
  if (pawn.facingZ !== 0) {
    const edge = Math.sign(pawn.facingZ) * side;
    length = Math.min(length, (edge - pivot.z) / pawn.facingZ);
  }
  yard.covers.forEach(({ x, z }, index) => {
    if ((crates[index] ?? 0) === 0) return;
    const front = (pivot.x - (x + halfWidth)) / -pawn.facingX;
    const besides = Math.abs(pivot.z + pawn.facingZ * front - z);
    if (besides < halfDepth + 0.1) length = Math.min(length, front);
  });
  return length;
}

/** The wall for everybody who runs, and whoever is closest to it for a gunner. */
export function findGoal(
  yard: Yard,
  own: number,
  { pawns }: Pick<Moment, "pawns">,
): ScenePlace | undefined {
  const me = pawns[own];
  if (!me) return undefined;
  if (!yard.isGunner(own)) return [rules.wallX, 0.6, me.z];
  const [prey] = pawns
    .filter((pawn, position) => !yard.isGunner(position) && !pawn.staggerSteps)
    .toSorted((one, other) => other.x - one.x);
  return prey && [prey.x, 1.2, prey.z];
}

/** Tells every hit and every stone once. */
export function createReporter(yard: Yard, readOwn: () => number) {
  return (moment: Moment, before: Moment): readonly Happening[] => {
    const own = readOwn();
    return [...moment.pawns.keys()].flatMap((position): Happening[] => {
      if (yard.isGunner(position)) return [];
      const [from, to] = [before, moment].map((clock) =>
        findShownStep(position, own, clock),
      ) as [number, number];
      const isNews = (step = -Infinity) => from < step && step <= to;
      const hit = yard.findLatestHit(position, to);
      if (isNews(hit?.step)) return [{ kind: "HIT", position, text: "Brei!" }];
      const knock = yard
        .knocksUntil(to)
        .findLast((one) => one.position === position);
      return isNews(knock?.step) ? [{ kind: "BRING", position }] : [];
    });
  };
}
