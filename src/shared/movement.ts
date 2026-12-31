// How pawns walk, jump and shove each other on a plane. The server decides with
// this code, and the browser runs the same code ahead of the server's answer.

import {
  type CarriedGag,
  feelsGag,
  findGagPace,
  gags,
  holdsGag,
  steerWithGag,
  useGag,
  wearOffGag,
} from "./gags.ts";

export const stepsPerSecond = 30;
export const stepMs = 1000 / stepsPerSecond;

// Lengths are in meters, speeds in meters per second.
export const bodyRadius = 0.5;
export const walkSpeed = 5;
const walkAcceleration = 40;
const friction = 30;
/** In the air, a pawn can only correct its direction a little. */
const airAcceleration = 12;
const gravity = 30;
const jumpSpeed = 9;
/** Below this height, nobody sees a falling pawn anymore. */
const lowestHeight = -20;
/**
 * A pawn stands on an obstacle as long as this much around its center touches
 * it. Less than the body, so that nobody visibly stands in the air.
 */
const footRadius = 0.25;

/** How far a shove reaches beyond the bodies. */
export const shoveReach = 0.9;
/** Cosine of the angle around the middle of a shove in which it hits. */
const shoveSpread = 0.5;
/**
 * If nobody is in front, a shove turns to somebody up to this far to the side,
 * as a cosine. Nobody has the time to aim. Whoever stands still turns around
 * completely, because their face only tells where they went last.
 */
const widestTurn = -0.5;
/** Whoever jumps higher than this escapes the shove. */
const shoveHeight = 0.8;
export const shoveSpeed = 10;
/** A shoved pawn slides, so it slows down less than one that brakes. */
const slideFriction = 18;
/**
 * After a hit, both stand still for so many steps. Without that, one of them is
 * gone before anybody has seen who hit whom.
 */
export const hitStopSteps = 2;
export const staggerDuration = 12 + hitStopSteps;
/** With so few steps of it left, somebody can be touched again. */
const shovableAgain = 4;
/**
 * Whoever was shoved stands firm for so long, counted from the hit. A shove then
 * only moves them a bit. Without that, whoever hammers the key next to somebody
 * would never let them do anything again.
 */
const firmDuration = 36;
/** In meters per second. */
const nudgeSpeed = 5;
export const shoveCoolDown = 24;
/** Whoever presses the key a bit too early shoves as soon as possible. */
const shovePatience = 8;
/** For so many more steps, a shove hits whoever runs into it. */
const shoveFollowThrough = 3;

/** Each pass halves what is left of an overlap that a border caused. */
const separationPasses = 4;

/** What a player wants to do during one step. */
export interface Input {
  /** Direction from -1 to 1 each. Together never faster than straight ahead. */
  x: number;
  z: number;
  /** Whether the key is down. Holding it jumps again after landing. */
  jump: boolean;
  /** Whether the key is down. Every shove needs a new press. */
  shove: boolean;
  /**
   * The pawns as this player saw them. Whoever was in reach on their screen gets
   * shoved, even if that is over by the time the input arrives.
   */
  seenPawns?: readonly Pawn[];
  /**
   * Which step of the others this player saw, with fractions. If a key was just
   * pressed, that is the moment it was. Missing for bots, who see the present.
   */
  seenStep?: number;
  /**
   * What this player did in the steps before, if it only arrived now. For games
   * in which every single press of a direction counts.
   */
  missed?: readonly Input[];
}

export const idle: Input = { x: 0, z: 0, jump: false, shove: false };

/** A pawn stands on the plane at y = 0. */
export interface Pawn extends PawnExtras {
  x: number;
  y: number;
  z: number;
  velocityX: number;
  velocityY: number;
  velocityZ: number;
  /** Direction of the face, with a length of 1. */
  facingX: number;
  facingZ: number;
  /** For how many more steps the pawn cannot do anything after a shove. */
  staggerSteps: number;
  /** For how many more steps the pawn cannot shove. */
  shoveCoolDownSteps: number;
}

/**
 * Whatever only some games need to know about a pawn. Travels in snapshots
 * without any other change, so it has to be data that JSON understands.
 */
export interface PawnExtras {
  /** Only while it ducks. That is up to the games that need it. */
  isDucking?: true;
  /** For how many steps it has been gathering strength, to push or to throw. */
  windUpSteps?: number;
  /** How far a dial was turned and how fast it turns, in marks. */
  dial?: { readonly turned: number; readonly spin: number };
  /** Until it can jump again, in games in which nobody may hop all the time. */
  jumpRestSteps?: number;
  /** Only for whoever sits on something that is steered, see `vehicle.ts`. */
  ride?: Ride;
  /** For whoever stands still and points at something instead of walking. */
  hand?: Hand;
  /** For how many steps somebody has held on to something in this round. */
  heldSteps?: number;
  /** Since how many steps they have let go of it. Missing until then. */
  freeSteps?: number;
  /** Only for whoever is on a chain: around what it bends on its way. */
  leash?: readonly Bend[];
  /** How many things it carries. */
  loot?: number;
  /** For how many steps it has been pulling at something. */
  pullSteps?: number;
  /** Only in the pickle jar: how sour somebody is by now, in percent. */
  sourness?: number;
  /** Only in the pickle jar, from falling in until they stand on a slice. */
  isWet?: true;
  /** How many bottles somebody carries, in the game that is about them. */
  load?: number;
  /** Only in the frying pan: how often somebody has burnt their feet, */
  blisters?: number;
  /** and in which step the last time. */
  burntAt?: number;
  /** Only below the sausages: when it jumped, and how often it was swept away. */
  skipping?: Skipping;
  /** For how many more steps nothing but slices is left of it. */
  slicedSteps?: number;
  /** Only while the key is down, because every shove needs a new press. */
  isShoveDown?: true;
  /** For how many more steps a press counts that came too early. */
  shoveWaitSteps?: number;
  /** For how many more steps a shove that has not hit anybody yet still can. */
  shoveReachSteps?: number;
  /** By whom, as long as it staggers from a shove. */
  shovedBy?: number;
  /** For how many more steps no shove can make it stagger. */
  firmSteps?: number;
  /** By whom, for as long as it stands still because of a shove in vain. */
  nudgedBy?: number;
  /** For how many more steps it stands still, because a shove has just hit. */
  stopSteps?: number;
  /** What it has picked up, or what that does to it, see `gags.ts`. */
  gag?: CarriedGag;
}

/** Steps in here are those that its own player saw. See `sausage-rope.ts`. */
export interface Skipping {
  /** So many times, the sausages swept it off its feet. */
  readonly bumps: number;
  /** The last sweep that was already judged. */
  readonly judgedAt: number;
  /** When it took off the last time. */
  readonly tookOffAt?: number;
  /** When it was swept away, as long as it flies because of that. */
  readonly sweptAt?: number;
  /** Only while the key is down, because every jump needs a new press. */
  readonly isKeyDown?: true;
  /** For how many more steps a press counts that came too early. */
  readonly waitSteps?: number;
}

/** What only a game with vehicles understands about a pawn. */
export interface Ride {
  /**
   * How far something is turned, raised or filled. Pages show these numbers as
   * evenly as a place, so each of them has to be a quantity.
   */
  readonly gauges: readonly number[];
  /** Everything else, such as the keys that are down. Counts as it is. */
  readonly marks: readonly number[];
}

export interface Hand {
  /** What it points at, by a number that only the game understands. */
  readonly slot: number;
  /** Which keys were down in the last step, because only new presses count. */
  readonly heldKeys: number;
}

/** Where a chain changes its direction, see `leash.ts`. */
export interface Bend {
  readonly x: number;
  readonly z: number;
  /** To which side it turns there, seen from above. 0 for a knot. */
  readonly side: -1 | 0 | 1;
  /** How many half turns it already lies around the post on top of that. */
  readonly halfTurns: number;
}

export interface Arena {
  /** Where the middle of the plane is. Without it, x and z are 0 there. */
  center?: { readonly x: number; readonly z: number };
  /** The plane reaches so far to both sides of its middle in x, */
  halfWidth: number;
  /** and so far in z. */
  halfDepth: number;
  /** Whether a wall surrounds the plane, or pawns fall off. */
  edge: "WALL" | "DROP";
  /** Where they are during this step, if there are any. */
  obstacles?: readonly Obstacle[];
  /**
   * For games that are about nothing but shoving somebody around: nobody stands
   * firm after they were shoved.
   */
  isRough?: true;
  /**
   * For games in which nobody may be held up by their own friends: everybody gets
   * past everybody else. Only shoves still hit.
   */
  letsPass?: true;
}

/** A box on the plane. It stops pawns, and whoever jumps high enough stands on it. */
export interface Obstacle {
  /** Its center. */
  x: number;
  z: number;
  halfWidth: number;
  halfDepth: number;
  height: number;
}

export function createPawn(x: number, z: number): Pawn {
  return {
    x: round(x),
    y: 0,
    z: round(z),
    velocityX: 0,
    velocityY: 0,
    velocityZ: 0,
    facingX: 0,
    facingZ: 1,
    staggerSteps: 0,
    shoveCoolDownSteps: 0,
  };
}

/** Fallen pawns never return on their own. */
export function hasFallen(pawn: Pawn): boolean {
  return pawn.y < 0;
}

/**
 * How a game moves its pawns by one step. The input at the same position belongs
 * to a pawn. Everything else a game has on its plane, such as obstacles, has to
 * follow from the number of the step, so that the browser can run it, too.
 */
export type MovePawns = (
  pawns: readonly Pawn[],
  inputs: readonly Input[],
  step: number,
) => Pawn[];

/**
 * Moves all pawns by one step on a plane without anything else on it.
 * @param positions Who they are, if a game only moves some of its pawns or
 * changes their order. A pawn remembers by whom it was shoved.
 */
export function movePawns(
  pawns: readonly Pawn[],
  inputs: readonly Input[],
  arena: Arena,
  positions: readonly number[] = [...pawns.keys()],
): Pawn[] {
  const moved = pawns.map((pawn, index) =>
    walk(pawn, inputs[index] ?? idle, arena),
  );
  shove(moved, pawns, inputs, positions, arena);
  separate(moved, arena);
  return moved.map(roundPawn);
}

function walk(pawn: Pawn, wish: Input, arena: Arena): Pawn {
  if (pawn.stopSteps) return { ...pawn, ...rest(pawn, wish) };
  const input = steerWithGag(pawn, wish);
  // A jump comes back to exactly the height it began at. Past the edge, that must
  // not count as standing, or whoever hops on and on never falls.
  const hasGround = arena.edge === "WALL" || isAbove(arena, pawn.x, pawn.z);
  const isGrounded =
    hasGround && pawn.y === findGround(pawn.x, pawn.z, pawn.y, arena);
  const isInControl = pawn.staggerSteps === 0 && !hasFallen(pawn);
  let { velocityX, velocityY, velocityZ, facingX, facingZ } = pawn;

  const length = Math.sqrt(input.x * input.x + input.z * input.z);
  const isWalking = isInControl && length > 0;
  if (isWalking) {
    facingX = input.x / length;
    facingZ = input.z / length;
  }
  const pace = walkSpeed * findGagPace(pawn);
  const speed = isWalking ? pace * Math.min(1, length) : 0;
  let change = 0;
  if (!isGrounded) change = isWalking ? airAcceleration : 0;
  else if (!isInControl) change = slideFriction;
  else change = isWalking ? walkAcceleration : friction;
  const missingX = facingX * speed - velocityX;
  const missingZ = facingZ * speed - velocityZ;
  const missing = Math.sqrt(missingX * missingX + missingZ * missingZ);
  if (missing > 0) {
    const share = Math.min(1, change / stepsPerSecond / missing);
    velocityX += missingX * share;
    velocityZ += missingZ * share;
  }

  if (isGrounded && isInControl && input.jump) velocityY = jumpSpeed;
  velocityY -= gravity / stepsPerSecond;
  const x = pawn.x + velocityX / stepsPerSecond;
  const z = pawn.z + velocityZ / stepsPerSecond;
  let y = pawn.y + velocityY / stepsPerSecond;
  const isAboveGround =
    !hasFallen(pawn) && (arena.edge === "WALL" || isAbove(arena, x, z));
  const ground = findGround(x, z, pawn.y, arena);
  if (isAboveGround && y <= ground) {
    y = ground;
    velocityY = 0;
  } else if (y <= lowestHeight) {
    y = lowestHeight;
    velocityX = velocityY = velocityZ = 0;
  }

  return {
    x,
    y,
    z,
    velocityX,
    velocityY,
    velocityZ,
    facingX,
    facingZ,
    ...rest(pawn, input),
  };
}

/** Everything about a pawn that only counts steps. */
function rest(pawn: Pawn, input: Input) {
  const staggerSteps = Math.max(0, pawn.staggerSteps - 1);
  const shoveWaitSteps = hasPressedShove(pawn, input)
    ? shovePatience
    : countDown(pawn.shoveWaitSteps);
  // Holding the key keeps the last step from passing, so that it must be
  // released before the next shove.
  const isHeld = input.shove && !shoveWaitSteps;
  return {
    staggerSteps,
    shoveCoolDownSteps: Math.max(isHeld ? 1 : 0, pawn.shoveCoolDownSteps - 1),
    isShoveDown: input.shove ? (true as const) : undefined,
    shoveWaitSteps,
    shoveReachSteps: countDown(pawn.shoveReachSteps),
    shovedBy: staggerSteps > 0 ? pawn.shovedBy : undefined,
    firmSteps: countDown(pawn.firmSteps),
    nudgedBy: countDown(pawn.stopSteps) ? pawn.nudgedBy : undefined,
    stopSteps: countDown(pawn.stopSteps),
    gag: wearOffGag(pawn),
  };
}

/** Nothing at all once it is over, so that messages stay short. */
function countDown(steps = 0): number | undefined {
  return steps > 1 ? steps - 1 : undefined;
}

function hasPressedShove(pawn: Pawn, { shove, missed = [] }: Input): boolean {
  // If several inputs arrive at once, the key may have been up in between.
  return shove && (!pawn.isShoveDown || missed.some((input) => !input.shove));
}

const origin = { x: 0, z: 0 };

function isAbove(arena: Arena, x: number, z: number): boolean {
  const { center = origin, halfWidth, halfDepth } = arena;
  return (
    Math.abs(x - center.x) <= halfWidth && Math.abs(z - center.z) <= halfDepth
  );
}

/** The highest surface at a place that is not above the pawn. */
export function findGround(
  x: number,
  z: number,
  y: number,
  arena: Pick<Arena, "obstacles">,
): number {
  let ground = 0;
  for (const obstacle of arena.obstacles ?? []) {
    if (obstacle.height > y || obstacle.height < ground) continue;
    const { distance } = wayFrom(obstacle, x, z);
    if (distance <= footRadius) ground = obstacle.height;
  }
  return ground;
}

/** Pushes away whoever is in reach of a pawn that shoves. */
function shove(
  moved: Pawn[],
  before: readonly Pawn[],
  inputs: readonly Input[],
  positions: readonly number[],
  { isRough }: Arena,
): void {
  const hits = moved.flatMap((pawn, by) => {
    if (!isShoving(pawn, before[by] as Pawn)) return [];
    const targets = findTargets(moved, before, by, inputs[by] ?? idle);
    if (targets.length > 0) pawn.shoveReachSteps = undefined;
    const speed = findShoveSpeed(pawn);
    const shoved = targets.map((target) => ({ by, speed, ...target }));
    spendGag(moved, pawn, shoved);
    return shoved;
  });
  // Only now, so that two who shove each other at the same time both stagger,
  // no matter who comes first in the list.
  for (const by of new Set(hits.map((hit) => hit.by))) {
    const pawn = moved[by] as Pawn;
    pawn.stopSteps = hitStopSteps;
    // All of the speed goes over to the other one, except for in the air, or
    // nobody could shove somebody on the way over a gap.
    if (pawn.velocityY === 0) pawn.velocityX = pawn.velocityZ = 0;
  }
  // Nobody stops a giant, not even for a moment.
  hits.push(...findTrampled(moved));
  moved.forEach((pawn, index) => {
    const own = hits.filter(({ target }) => target === index);
    const [closest] = own.toSorted((a, b) => a.distance - b.distance);
    if (!closest) return;
    const x = own.reduce((sum, hit) => sum + hit.x, 0);
    const z = own.reduce((sum, hit) => sum + hit.z, 0);
    // Nobody flies twice as fast because two of them had the same idea.
    const strength = closest.speed / Math.max(1, Math.sqrt(x * x + z * z));
    const by = positions[closest.by];
    pawn.stopSteps = hitStopSteps;
    if (pawn.firmSteps || feelsGag(pawn, "MANURE")) {
      pawn.nudgedBy = by;
      pawn.velocityX += (x * strength * nudgeSpeed) / shoveSpeed;
      pawn.velocityZ += (z * strength * nudgeSpeed) / shoveSpeed;
      return;
    }
    pawn.velocityX = x * strength;
    pawn.velocityZ = z * strength;
    if (!isRough) pawn.firmSteps = firmDuration;
    pawn.staggerSteps = staggerDuration;
    pawn.shovedBy = by;
  });
}

/** How fast somebody flies who is shoved by this pawn. */
function findShoveSpeed(pawn: Pawn): number {
  if (holdsGag(pawn, "GLOVE")) return gags.gloveSpeed;
  if (holdsGag(pawn, "BEANS")) return gags.beansSpeed;
  return feelsGag(pawn, "MANURE") ? gags.giantSpeed : shoveSpeed;
}

/** Whoever shoves with something in their hands does not have it afterwards. */
function spendGag(
  moved: readonly Pawn[],
  pawn: Pawn,
  hits: readonly { readonly target: number }[],
): void {
  const { gag: spent } = pawn;
  if (!spent) return;
  if (holdsGag(pawn, "BEANS")) {
    // These go off in any case.
    pawn.gag = useGag(spent);
    pawn.shoveReachSteps = undefined;
    if (pawn.velocityY === 0) pawn.velocityY = gags.beansLift;
    return;
  }
  const [hit] = hits;
  const target = hit && moved[hit.target];
  if (!target) return;
  if (holdsGag(pawn, "GLOVE")) pawn.gag = useGag(spent);
  if (holdsGag(pawn, "BUCKET")) {
    target.gag = useGag(spent);
    pawn.gag = undefined;
  }
}

/** Everybody who is in the way of a giant. */
function findTrampled(moved: readonly Pawn[]) {
  return moved.flatMap((giant, by) => {
    const { velocityX, velocityZ } = giant;
    const pace = Math.sqrt(velocityX * velocityX + velocityZ * velocityZ);
    const isRunning = pace >= gags.trampleFrom && giant.staggerSteps === 0;
    if (!isRunning || !feelsGag(giant, "MANURE") || hasFallen(giant)) {
      return [];
    }
    return moved.flatMap((other, target) => {
      const isThere =
        target !== by &&
        !hasFallen(other) &&
        !other.firmSteps &&
        !feelsGag(other, "MANURE") &&
        Math.abs(other.y - giant.y) <= shoveHeight;
      const way = wayBetween(giant, other);
      if (!isThere || way.distance > gags.trampleReach) return [];
      return [{ by, target, speed: gags.trampleSpeed, ...way, cosine: 1 }];
    });
  });
}

/** Begins a shove if the player wants one, and tells whether it can hit. */
function isShoving(pawn: Pawn, before: Pawn): boolean {
  const isAble =
    before.staggerSteps === 0 && !before.stopSteps && !hasFallen(pawn);
  if (isAble && before.shoveCoolDownSteps === 0 && pawn.shoveWaitSteps) {
    pawn.shoveCoolDownSteps = shoveCoolDown;
    pawn.shoveWaitSteps = undefined;
    pawn.shoveReachSteps = shoveFollowThrough + 1;
  }
  if (!isAble) pawn.shoveReachSteps = undefined;
  return pawn.shoveReachSteps !== undefined;
}

/** Whom a shove hits: everybody in front, or else the closest one around. */
function findTargets(
  moved: readonly Pawn[],
  before: readonly Pawn[],
  by: number,
  input: Input,
) {
  const pawn = moved[by] as Pawn;
  const hasGlove = holdsGag(pawn, "GLOVE");
  const hasBeans = holdsGag(pawn, "BEANS");
  const reach = hasGlove
    ? gags.gloveReach
    : hasBeans
      ? gags.beansReach
      : 2 * bodyRadius + shoveReach;
  const inReach = moved.flatMap((other, target) => {
    if (target === by || hasFallen(other)) return [];
    const seen = input.seenPawns?.[target] ?? other;
    const { shovedBy, staggerSteps } =
      (input.seenPawns ?? before)[target] ?? other;
    // Whoever flies cannot be hit once more before they almost stand again.
    if (shovedBy !== undefined && staggerSteps > shovableAgain) return [];
    if (Math.abs(seen.y - pawn.y) > shoveHeight) return [];
    const way = wayBetween(pawn, seen);
    if (way.distance > reach) return [];
    const cosine = way.x * pawn.facingX + way.z * pawn.facingZ;
    return [{ target, ...way, cosine }];
  });
  if (hasBeans) return inReach;
  if (hasGlove) return findPunched(inReach);
  const ahead = inReach.filter(({ cosine }) => cosine >= shoveSpread);
  if (ahead.length > 0) return ahead;
  const isStanding = input.x === 0 && input.z === 0;
  const [closest] = inReach
    .filter(({ cosine }) => isStanding || cosine >= widestTurn)
    .toSorted((a, b) => a.distance - b.distance);
  if (!closest) return [];
  return inReach.filter(
    ({ x, z }) => x * closest.x + z * closest.z >= shoveSpread,
  );
}

/** A glove only hits one: the closest one in front, or else right next to it. */
function findPunched<Target extends { distance: number; cosine: number }>(
  inReach: readonly Target[],
): Target[] {
  return inReach
    .filter(
      ({ distance, cosine }) =>
        cosine >= gags.gloveSpread || distance <= 2 * bodyRadius + shoveReach,
    )
    .toSorted((one, other) => one.distance - other.distance)
    .slice(0, 1);
}

/** Keeps bodies out of each other and of obstacles, and inside of the walls. */
function separate(pawns: Pawn[], arena: Arena): void {
  for (let pass = 0; pass < separationPasses; pass++) {
    if (!arena.letsPass) keepApart(pawns, pass);
    if (arena.edge === "WALL") {
      for (const pawn of pawns) keepInside(pawn, arena);
    }
    for (const obstacle of arena.obstacles ?? []) {
      for (const pawn of pawns) keepOut(pawn, obstacle);
    }
  }
}

/**
 * Finds out for everybody first how far they have to give way, and moves them
 * afterwards. If one pair after the other did, whoever comes first in the list
 * would hold their ground better in a crowd.
 */
function keepApart(pawns: readonly Pawn[], pass: number): void {
  const pushes = pawns.map(() => ({ x: 0, z: 0, speedX: 0, speedZ: 0 }));
  const contacts = pawns.map(() => 0);
  pawns.forEach((pawn, index) => {
    pawns.forEach((other, otherIndex) => {
      const push = pushes[index];
      if (!push || other === pawn) return;
      if (hasFallen(pawn) || hasFallen(other)) return;
      const way = wayBetween(pawn, other);
      const { distance } = way;
      const { x, z } = distance > 0 ? way : findWayOut(index, otherIndex, pass);
      const overlap = 2 * bodyRadius - distance;
      if (overlap <= 0) return;
      contacts[index] = (contacts[index] ?? 0) + 1;
      push.x -= (x * overlap) / 2;
      push.z -= (z * overlap) / 2;
      // Both go on with the same speed, so whoever walks pushes the other along.
      const approach =
        (pawn.velocityX - other.velocityX) * x +
        (pawn.velocityZ - other.velocityZ) * z;
      if (approach <= 0) return;
      push.speedX -= (x * approach) / 2;
      push.speedZ -= (z * approach) / 2;
    });
  });
  pawns.forEach((pawn, index) => {
    const push = pushes[index];
    const count = contacts[index] ?? 0;
    if (!push || count === 0) return;
    pawn.x += push.x;
    pawn.z += push.z;
    pawn.velocityX += push.speedX / count;
    pawn.velocityZ += push.speedZ / count;
  });
}

/**
 * Two at the very same place have to agree on who goes where. If something is in
 * the way there, the next pass tries another direction.
 */
function findWayOut(index: number, other: number, pass: number) {
  const side = index < other ? 1 : -1;
  return pass % 2 === 0 ? { x: side, z: 0 } : { x: 0, z: side };
}

function keepInside(pawn: Pawn, arena: Arena): void {
  const { center = origin } = arena;
  const limitX = arena.halfWidth - bodyRadius;
  const limitZ = arena.halfDepth - bodyRadius;
  if (Math.abs(pawn.x - center.x) > limitX) {
    pawn.x = center.x + (pawn.x > center.x ? limitX : -limitX);
    pawn.velocityX = 0;
  }
  if (Math.abs(pawn.z - center.z) > limitZ) {
    pawn.z = center.z + (pawn.z > center.z ? limitZ : -limitZ);
    pawn.velocityZ = 0;
  }
}

function keepOut(pawn: Pawn, obstacle: Obstacle): void {
  if (hasFallen(pawn) || pawn.y >= obstacle.height) return;
  const { x, z, distance } = wayFrom(obstacle, pawn.x, pawn.z);
  const overlap = bodyRadius - distance;
  if (overlap <= 0) return;
  pawn.x += x * overlap;
  pawn.z += z * overlap;
  const approach = pawn.velocityX * x + pawn.velocityZ * z;
  if (approach >= 0) return;
  pawn.velocityX -= x * approach;
  pawn.velocityZ -= z * approach;
}

/** The shortest way from the sides of an obstacle to a place. Negative inside. */
export function wayFrom(
  obstacle: Omit<Obstacle, "height">,
  x: number,
  z: number,
) {
  const signX = x < obstacle.x ? -1 : 1;
  const signZ = z < obstacle.z ? -1 : 1;
  const beyondX = Math.abs(x - obstacle.x) - obstacle.halfWidth;
  const beyondZ = Math.abs(z - obstacle.z) - obstacle.halfDepth;
  if (beyondX > 0 && beyondZ > 0) {
    const distance = Math.sqrt(beyondX * beyondX + beyondZ * beyondZ);
    return {
      x: (signX * beyondX) / distance,
      z: (signZ * beyondZ) / distance,
      distance,
    };
  }
  return beyondX > beyondZ
    ? { x: signX, z: 0, distance: beyondX }
    : { x: 0, z: signZ, distance: beyondZ };
}

/** The direction from one pawn to another. */
function wayBetween(from: Pawn, to: Pawn) {
  const x = to.x - from.x;
  const z = to.z - from.z;
  // Math.hypot may differ in the last digit between browsers, the square root
  // does not.
  const distance = Math.sqrt(x * x + z * z);
  if (distance === 0) return { x: from.facingX, z: from.facingZ, distance };
  return { x: x / distance, z: z / distance, distance };
}

/**
 * Every step ends with rounded numbers. That way a short message carries the
 * exact state, and both sides go on from the same one.
 */
function roundPawn(pawn: Pawn): Pawn {
  const { isShoveDown, shoveWaitSteps, shoveReachSteps } = pawn;
  const { shovedBy, firmSteps, nudgedBy, stopSteps, gag: carried } = pawn;
  return {
    x: round(pawn.x),
    y: round(pawn.y),
    z: round(pawn.z),
    velocityX: round(pawn.velocityX),
    velocityY: round(pawn.velocityY),
    velocityZ: round(pawn.velocityZ),
    facingX: round(pawn.facingX),
    facingZ: round(pawn.facingZ),
    staggerSteps: pawn.staggerSteps,
    shoveCoolDownSteps: pawn.shoveCoolDownSteps,
    // Whatever does not count at the moment is left out, not undefined.
    ...(isShoveDown && { isShoveDown }),
    ...(shoveWaitSteps && { shoveWaitSteps }),
    ...(shoveReachSteps && { shoveReachSteps }),
    ...(shovedBy !== undefined && { shovedBy }),
    ...(firmSteps && { firmSteps }),
    ...(nudgedBy !== undefined && { nudgedBy }),
    ...(stopSteps && { stopSteps }),
    ...(carried && { gag: carried }),
  };
}

export function round(value: number): number {
  // Adding zero turns -0 into 0, which JSON does not tell apart.
  return Math.round(value * 1000) / 1000 + 0;
}
