import { MathUtils, Matrix4, Vector3 } from "three";
import {
  buildCoin,
  createPopcorn,
  createSmoke,
  createSplinters,
  FlameJet,
} from "../finale/effects.ts";
import { Bursts } from "../finale/particles.ts";
import type { FigureName } from "../figures/cast.ts";
import type { Figure } from "../figures/figure.ts";
import { placeOn } from "../figures/wear.ts";
import { cel } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart, type Position } from "../ink/parts.ts";
import { buildCrate } from "../minigame/goods.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBlock,
  createCylinder,
} from "../shapes/geometries.ts";
import { crateLandsMs, throwPlans } from "./throws.ts";

const { clamp, lerp, smoothstep } = MathUtils;

/** One frame of a throw. All times are in seconds since it was announced. */
export interface ThrowMoment {
  readonly figure: Figure;
  readonly seconds: number;
  /** The same for the last frame */
  readonly before: number;
  /** Where the middle of every die will lie. */
  readonly grounds: readonly Vector3[];
  /** Where every die is now. */
  readonly dice: readonly Vector3[];
}

/** What belongs to the throw of a figure, besides the figure and the dice. */
export interface ThrowAct {
  /**
   * Writes into `target` where a die is before it is thrown.
   * @returns how large it is by then. At 0, it is not to be seen yet.
   */
  hold(moment: ThrowMoment, index: number, target: Vector3): number;
  show(moment: ThrowMoment): void;
  /** The same for a die that nobody wants, see `rejections`. */
  reject?(share: number, before: number, place: Vector3): void;
  /** Lets go on whatever flies, no matter whether the throw is over. */
  advance(seconds: number): void;
  hide(): void;
}

/** Whether a moment lies between the last frame and this one. */
export function isDue(at: number, before: number, now: number): boolean {
  return before < at && at <= now;
}

const matrix = new Matrix4();
const place = new Vector3();
const direction = new Vector3();

/** Everything was made for the stage of the winners, who are smaller there. */
const scale = 1.45;

/** A place in the coordinates of the design, on a chest that moves. */
function findPlace(
  figure: Figure,
  position: Position,
  target: Vector3,
): Vector3 {
  return target.set(...position).applyMatrix4(placeOn(figure, "chest", matrix));
}

function findMiddle(places: readonly Vector3[], target: Vector3): Vector3 {
  target.set(0, 0, 0);
  for (const one of places) target.addScaledVector(one, 1 / places.length);
  return target;
}

type CreateAct = (pieces: Pieces) => ThrowAct;

const createKnarzAct: CreateAct = (pieces) => {
  const size = { halfWidth: 0.72, halfDepth: 0.44, height: 0.66 };
  const crate = pieces.add((thing) => buildCrate(thing, size));
  const splinters = createSplinters(pieces, { count: 34, seed: 5, scale });
  const slam = throwPlans.KNARZ.releaseMs / 1000;
  const landing = crateLandsMs / 1000;
  return {
    hold({ grounds }, _, target) {
      findMiddle(grounds, target);
      return 0;
    },
    show({ seconds, before, grounds }) {
      findMiddle(grounds, crate.position);
      if (isDue(slam, before, seconds)) {
        splinters.burst(crate.position, { count: 34, spread: 4.2, rise: 5.4 });
      }
      if (seconds >= slam) return hidePiece(crate);
      // Somebody drops it into the picture, and it gives in a little.
      const falling = clamp(seconds / landing, 0, 1);
      const dent = 0.12 * Math.exp(-(seconds - landing) * 22);
      const squash = falling < 1 ? 0 : dent;
      crate.position.y += 2.6 * (1 - falling ** 2) - 0.05;
      crate.position.y -= (squash * size.height) / 2;
      crate.rotation.y = 0.12;
      crate.scale.set(1 + squash, 1 - squash, 1 + squash);
    },
    advance: (seconds) => splinters.advance(seconds),
    hide() {
      hidePiece(crate);
      splinters.hide();
    },
  };
};

const createZunderAct: CreateAct = (pieces) => {
  const flames = new FlameJet(pieces, {
    count: 26,
    seconds: 0.26,
    reach: 2.1,
    scale: 1.7,
  });
  const smoke = createSmoke(pieces, { count: 16, seed: 9, scale: 1.2 });
  const { releaseMs, touchMs } = throwPlans.ZUNDER;
  const spitting = { from: releaseMs / 1000 - 0.07, until: 0.84 };
  const mouth: Position = [0.02, 1.98, 0.5];
  const puffs = Array.from(
    { length: 5 },
    (_, index) => touchMs / 1000 + index * 0.22,
  );
  return {
    hold({ figure }, _, target) {
      findPlace(figure, mouth, target);
      return 0;
    },
    show({ figure, seconds, before, grounds, dice }) {
      findPlace(figure, mouth, place);
      findMiddle(grounds, direction).sub(place).normalize();
      flames.show(seconds, spitting, place, direction);
      if (isDue(spitting.until + 0.1, before, seconds)) {
        smoke.burst(place, { count: 2, spread: 0.25, rise: 0.5 });
      }
      // They have been in there with everything else.
      for (const at of puffs) {
        if (!isDue(at, before, seconds)) continue;
        for (const die of dice) {
          // From behind, or it would look like one more pip.
          direction.copy(die).setZ(die.z - 0.4);
          smoke.burst(direction, { count: 1, spread: 0.3, rise: 0.8 });
        }
      }
    },
    reject(share, before, from) {
      if (Math.floor(share * 6) > Math.floor(before * 6)) {
        smoke.burst(from, { count: 1, spread: 0.3, rise: 0.1 });
      }
    },
    advance: (seconds) => smoke.advance(seconds),
    hide() {
      flames.hide();
      smoke.hide();
    },
  };
};

const createBaronAct: CreateAct = () => {
  const { releaseMs, startSize } = throwPlans.BARON;
  const outAt = 0.15;
  return {
    hold({ figure, seconds }, index, target) {
      figure.placeOf("leftHand", target);
      // One after the other, they slide out of the sleeve onto the palm.
      const share = smoothstep(seconds - index * 0.06, outAt, 0.32);
      target.y += lerp(0, 0.16, share);
      target.x += (index - 0.5) * 0.26 * share;
      return seconds * 1000 < releaseMs + 200 ? share * startSize : startSize;
    },
    show() {},
    advance() {},
    hide() {},
  };
};

const createSplitterAct: CreateAct = () => ({
  hold({ figure, seconds, grounds }, index, target) {
    const ground = grounds[index];
    if (!ground) return 0;
    // Close to the boot. From there on, it is a matter of taste.
    findMiddle(grounds, place);
    target.copy(ground);
    target.x += (ground.x - place.x) * -0.1;
    target.z = lerp(figure.position.z, ground.z, 0.62);
    const falling = clamp((seconds - index * 0.03) / 0.16, 0, 1);
    target.y += 1.1 * (1 - falling ** 2);
    return clamp(seconds / 0.06, 0, 1);
  },
  show() {},
  advance() {},
  hide() {},
});

const createLockeAct: CreateAct = (pieces) => {
  const rag = cel("#c2577a");
  // Nobody has looked in there for years.
  const belongings = new Bursts(pieces, {
    count: 32,
    shapes: [
      (part) => buildCoin(part, 0.165),
      // A lipstick
      (part) => {
        const tube = createCylinder(0.075, 0.075, 0.24, 10);
        addPart(part, tube, cel(palette.acid));
        const tip = createCylinder(0.045, 0.054, 0.15, 10);
        addPart(part, tip, cel(palette.red), [0, 0.18, 0]);
      },
      // Knitting that will never be finished
      (part) => {
        addPart(part, createBall(0.225, 12, 9), rag);
        const needle = createCylinder(0.021, 0.021, 0.84, 6);
        addPart(part, needle, cel(palette.steel)).rotation.z = 0.8;
      },
      // A sausage, just in case
      (part) => {
        const sausage = createCylinder(0.09, 0.09, 0.45, 10);
        addPart(part, sausage, cel("#a4482f"));
        for (const side of [-1, 1]) {
          const end = createBall(0.09, 10, 7);
          addPart(part, end, cel("#a4482f"), [0, side * 0.225, 0]);
        }
      },
      // A key to a house that is not hers
      (part) => {
        const steel = cel(palette.steel);
        addPart(part, createBlock(0.075, 0.45, 0.045), steel);
        const bow = createCylinder(0.135, 0.135, 0.045, 12);
        addPart(part, bow, steel, [0, 0.27, 0]).rotation.x = Math.PI / 2;
        addPart(part, createBlock(0.15, 0.06, 0.045), steel, [0.075, -0.18, 0]);
      },
      // Spare teeth
      (part) => {
        const gum = createCylinder(0.165, 0.165, 0.09, 14);
        addPart(part, gum, cel("#d98291"));
        for (const x of [-0.09, 0, 0.09]) {
          const tooth = createBlock(0.075, 0.12, 0.075);
          addPart(part, tooth, cel(palette.bone), [x, 0.075, 0.12]);
        }
      },
    ],
    gravity: 10,
    seconds: 1,
    seed: 21,
  });
  const { releaseMs } = throwPlans.LOCKE;
  const showers = [-0.02, 0.1, 0.22, 0.32].map(
    (later) => releaseMs / 1000 + later,
  );
  return {
    hold({ figure }, _, target) {
      figure.placeOf("leftHand", target);
      return 0;
    },
    show({ figure, seconds, before }) {
      for (const at of showers) {
        if (!isDue(at, before, seconds)) continue;
        figure.placeOf("leftHand", place);
        belongings.burst(place, {
          count: 8,
          spread: 2.6,
          rise: 2.2,
          drift: [0.4, 0, 0.9],
        });
      }
    },
    advance: (seconds) => belongings.advance(seconds),
    hide: () => belongings.hide(),
  };
};

const createKolbenAct: CreateAct = (pieces) => {
  const popcorn = createPopcorn(pieces, { count: 48, seed: 13, scale: 1.6 });
  const { releaseMs } = throwPlans.KOLBEN;
  const pops = [0, 0.1, 0.2].map((later) => releaseMs / 1000 + later);
  const top: Position = [0.04, 2.7, 0.05];
  return {
    hold({ figure }, _, target) {
      findPlace(figure, top, target);
      return 0;
    },
    show({ figure, seconds, before }) {
      for (const at of pops) {
        if (!isDue(at, before, seconds)) continue;
        findPlace(figure, top, place);
        popcorn.burst(place, { count: 13, spread: 2.4, rise: 5 });
      }
    },
    reject(share, before, from) {
      if (!isDue(popsAt, before, share)) return;
      popcorn.burst(from, { count: 9, spread: 2.2, rise: 4 });
    },
    advance: (seconds) => popcorn.advance(seconds),
    hide: () => popcorn.hide(),
  };
};

/** A die that nobody wants swells up until then, as a share of the time. */
export const popsAt = 0.55;

const creators: Readonly<Record<FigureName, CreateAct>> = {
  KNARZ: createKnarzAct,
  ZUNDER: createZunderAct,
  BARON: createBaronAct,
  SPLITTER: createSplitterAct,
  LOCKE: createLockeAct,
  KOLBEN: createKolbenAct,
};

/** Has to be called before the pieces are baked. */
export function createThrowAct(name: FigureName, pieces: Pieces): ThrowAct {
  const act = creators[name](pieces);
  act.hide();
  return act;
}
