import {
  addGagRain,
  type GagDrop,
  GagRain,
  isLying,
} from "../../shared/minigames/gag-rain.ts";
import { gagFields } from "../../shared/minigames/gag-fields.ts";
import { feelsGag, gags, holdsGag } from "../../shared/gags.ts";
import {
  hasFallen,
  type Input,
  type Pawn,
  stepsPerSecond,
} from "../../shared/movement.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength, Minigame } from "./minigame.ts";

/** Lets it rain gags into a game, if that is one of those in which it does. */
export function letGagsRain(game: Minigame): Minigame {
  const findField = gagFields[game.id];
  if (!findField) return game;
  return {
    ...game,
    create(start) {
      const { figureCount, random } = start;
      const round = game.create(start);
      const rain = new GagRain(findField(figureCount), figureCount, random);
      return {
        rules: addGagRain(round.rules, rain),
        createBot: (options) =>
          enjoyGags(round.createBot(options), () => rain.drops, options),
      };
    },
  };
}

/** How likely somebody runs after one that is on their way. */
const greed: Record<BotStrength, number> = {
  WEAK: 0.4,
  AVERAGE: 0.6,
  STRONG: 0.8,
};
/** Further away, it is not worth it. */
const greedyDistance = 3.4;
/** How long somebody waits for a good moment, in steps, and the rest by chance. */
const aim = { least: 9, most: 30 };
/** Until somebody with a bucket on the head has understood where they go. */
const confusedSteps = 0.8 * stepsPerSecond;
/** The bots do not shoot as far as the glove does. */
const gloveRange = gags.gloveReach - 0.6;
const bucketRange = 1.7;
const beansRange = 2.3;

/**
 * Lets a bot play with what falls down. It never gives up its own plan for it: it
 * only picks up what lies more or less where it goes anyway.
 */
export function enjoyGags(
  steer: Autopilot,
  readDrops: () => readonly GagDrop[],
  { position, strength, random }: BotOptions,
): Autopilot {
  /** Whether it wants to have it, by the number of the drop. */
  const wanted = new Map<number, boolean>();
  let readyAt: number | undefined;
  let confusedUntil: number | undefined;

  function wants({ id }: GagDrop): boolean {
    const known = wanted.get(id);
    if (known !== undefined) return known;
    const isWanted = random() < greed[strength];
    wanted.set(id, isWanted);
    return isWanted;
  }

  function findPrey(me: Pawn, step: number): GagDrop | undefined {
    return readDrops()
      .filter(
        (drop) =>
          isLying(drop, step + stepsPerSecond / 2) &&
          distanceBetween(me, drop) <= greedyDistance &&
          wants(drop),
      )
      .toSorted(
        (one, other) => distanceBetween(me, one) - distanceBetween(me, other),
      )[0];
  }

  function shoveWithGag(
    me: Pawn,
    pawns: readonly Pawn[],
    step: number,
  ): Input | undefined {
    readyAt ??=
      step + aim.least + Math.floor(random() * (aim.most - aim.least));
    if (step < readyAt || me.shoveCoolDownSteps > 0 || me.isShoveDown) {
      return undefined;
    }
    const range = holdsGag(me, "GLOVE")
      ? gloveRange
      : holdsGag(me, "BUCKET")
        ? bucketRange
        : beansRange;
    const [victim] = pawns
      .filter((pawn, index) => index !== position && !hasFallen(pawn))
      .map((pawn) => ({ pawn, distance: distanceBetween(me, pawn) }))
      .filter(({ distance }) => distance > 0 && distance <= range)
      .toSorted((one, other) => one.distance - other.distance);
    if (!victim) return undefined;
    const { pawn, distance } = victim;
    readyAt = undefined;
    return {
      x: (pawn.x - me.x) / distance,
      z: (pawn.z - me.z) / distance,
      jump: false,
      shove: true,
    };
  }

  return (pawns, step) => {
    const wish = steer(pawns, step);
    const me = pawns[position];
    if (!me || hasFallen(me) || me.staggerSteps > 0) return wish;
    if (feelsGag(me, "BUCKET")) {
      confusedUntil ??= step + confusedSteps;
      const isConfused = step < confusedUntil;
      return isConfused ? wish : { ...wish, x: -wish.x, z: -wish.z };
    }
    confusedUntil = undefined;
    if (me.gag) {
      const isWaiting = me.gag.stepsLeft === undefined;
      return (isWaiting && shoveWithGag(me, pawns, step)) || wish;
    }
    readyAt = undefined;
    const prey = findPrey(me, step);
    if (!prey) return wish;
    const distance = distanceBetween(me, prey) || 1;
    const way = {
      x: (prey.x - me.x) / distance,
      z: (prey.z - me.z) / distance,
    };
    // Whoever has to get away from something does not turn around for a bucket.
    const isOnTheWay = wish.x * way.x + wish.z * way.z >= 0;
    return isOnTheWay ? { ...wish, ...way } : wish;
  };
}

function distanceBetween(
  one: { readonly x: number; readonly z: number },
  other: { readonly x: number; readonly z: number },
): number {
  return Math.hypot(one.x - other.x, one.z - other.z);
}
