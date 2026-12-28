// How pawns walk, jump and shove each other on a plane. The server decides with
// this code, and the browser runs the same code ahead of the server's answer.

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
const shoveReach = 0.9;
/** Cosine of the largest angle between facing and target. */
const shoveSpread = 0.5;
/** Whoever jumps higher than this escapes the shove. */
const shoveHeight = 0.8;
export const shoveSpeed = 9;
/** A shoved pawn slides, so it slows down less than one that brakes. */
const slideFriction = 18;
const staggerDuration = 12;
export const shoveCoolDown = 24;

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
  /** For how many more steps nothing but slices is left of it. */
  slicedSteps?: number;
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

/** Moves all pawns by one step on a plane without anything else on it. */
export function movePawns(
  pawns: readonly Pawn[],
  inputs: readonly Input[],
  arena: Arena,
): Pawn[] {
  const moved = pawns.map((pawn, index) =>
    walk(pawn, inputs[index] ?? idle, arena),
  );
  shove(moved, pawns, inputs);
  separate(moved, arena);
  return moved.map(roundPawn);
}

function walk(pawn: Pawn, input: Input, arena: Arena): Pawn {
  const isGrounded = pawn.y === findGround(pawn.x, pawn.z, pawn.y, arena);
  const isInControl = pawn.staggerSteps === 0 && !hasFallen(pawn);
  let { velocityX, velocityY, velocityZ, facingX, facingZ } = pawn;

  const length = Math.sqrt(input.x * input.x + input.z * input.z);
  const isWalking = isInControl && length > 0;
  if (isWalking) {
    facingX = input.x / length;
    facingZ = input.z / length;
  }
  const speed = isWalking ? walkSpeed * Math.min(1, length) : 0;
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
    staggerSteps: Math.max(0, pawn.staggerSteps - 1),
    // Holding the key keeps the last step from passing, so that it must be
    // released before the next shove.
    shoveCoolDownSteps: Math.max(
      input.shove ? 1 : 0,
      pawn.shoveCoolDownSteps - 1,
    ),
  };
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

/** Pushes away everyone who stands in front of a pawn that shoves. */
function shove(
  moved: Pawn[],
  before: readonly Pawn[],
  inputs: readonly Input[],
): void {
  const pushes = moved.map(() => ({ x: 0, z: 0, isHit: false }));
  moved.forEach((pawn, index) => {
    const { staggerSteps, shoveCoolDownSteps } = before[index] as Pawn;
    const input = inputs[index];
    if (!input?.shove || staggerSteps > 0 || shoveCoolDownSteps > 0) return;
    if (hasFallen(pawn)) return;
    pawn.shoveCoolDownSteps = shoveCoolDown;
    moved.forEach((target, targetIndex) => {
      const push = pushes[targetIndex];
      if (target === pawn || !push || hasFallen(target)) return;
      const seen = input.seenPawns?.[targetIndex] ?? target;
      if (Math.abs(seen.y - pawn.y) > shoveHeight) return;
      const { x, z, distance } = wayBetween(pawn, seen);
      if (distance > 2 * bodyRadius + shoveReach) return;
      if (x * pawn.facingX + z * pawn.facingZ < shoveSpread) return;
      push.x += x;
      push.z += z;
      push.isHit = true;
    });
  });
  // Only now, so that two who shove each other at the same time both stagger,
  // no matter who comes first in the list.
  pushes.forEach((push, index) => {
    const pawn = moved[index];
    if (!pawn || !push.isHit) return;
    pawn.velocityX = push.x * shoveSpeed;
    pawn.velocityZ = push.z * shoveSpeed;
    pawn.staggerSteps = staggerDuration;
  });
}

/** Keeps bodies out of each other and of obstacles, and inside of the walls. */
function separate(pawns: Pawn[], arena: Arena): void {
  for (let pass = 0; pass < separationPasses; pass++) {
    pawns.forEach((pawn, index) => {
      for (const other of pawns.slice(index + 1)) keepApart(pawn, other);
    });
    if (arena.edge === "WALL") {
      for (const pawn of pawns) keepInside(pawn, arena);
    }
    for (const obstacle of arena.obstacles ?? []) {
      for (const pawn of pawns) keepOut(pawn, obstacle);
    }
  }
}

function keepApart(pawn: Pawn, other: Pawn): void {
  if (hasFallen(pawn) || hasFallen(other)) return;
  const { x, z, distance } = wayBetween(pawn, other);
  const overlap = 2 * bodyRadius - distance;
  if (overlap <= 0) return;
  pawn.x -= (x * overlap) / 2;
  pawn.z -= (z * overlap) / 2;
  other.x += (x * overlap) / 2;
  other.z += (z * overlap) / 2;
  // Both go on with the same speed, so whoever walks pushes the other along.
  const approach =
    (pawn.velocityX - other.velocityX) * x +
    (pawn.velocityZ - other.velocityZ) * z;
  if (approach <= 0) return;
  pawn.velocityX -= (x * approach) / 2;
  pawn.velocityZ -= (z * approach) / 2;
  other.velocityX += (x * approach) / 2;
  other.velocityZ += (z * approach) / 2;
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
  };
}

export function round(value: number): number {
  // Adding zero turns -0 into 0, which JSON does not tell apart.
  return Math.round(value * 1000) / 1000 + 0;
}
