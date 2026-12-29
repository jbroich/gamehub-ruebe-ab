import { type Object3D, Vector3 } from "three";
import type { Baker } from "../ink/baker.ts";
import type { Part } from "../ink/parts.ts";
import type { Tone } from "../ink/tone.ts";

/**
 * In a minigame, whoever plays comes first, then whatever they have to catch,
 * dodge or reach, and then the ground below them. All of these numbers let the
 * rest step back, like the ones of the board in `district/emphasis.ts`.
 * Strengths are the ones of a `Tone`.
 */
export const emphasis = {
  /** Whatever is behind and beside the field, where nobody ever gets to */
  surroundings: { strength: 0.68, strokes: 0.25 },
  /** Whatever belongs to the field, but tells nobody what to do */
  setting: { strength: 0.4, strokes: 0.5 },
  /**
   * The ground of the field. It hardly takes any strokes, and the shadows of the
   * scenery on it are pale.
   */
  ground: { strength: 0.5, strokes: 0.2 },
  /** Outlines of whatever is quiet, compared to all others */
  quietLines: { width: 0.7, strength: 0.6 },
} as const;

/** So many numbers belong to quiet things, see `Baker`. */
const mostQuietThings = 90;

export type Loudness = "surroundings" | "setting" | "ground";

/** @param color What a surface of medium brightness looks like in the picture. */
export function createTone(loudness: Loudness, color: string): Tone {
  return { ...emphasis[loudness], color, isQuiet: true };
}

const tones = new WeakMap<Object3D, Tone | "NONE">();

/**
 * Says how far something steps back, or that it never does, wherever it is.
 * Whatever is built into it does the same.
 */
export function giveTone<Kind extends Object3D>(
  object: Kind,
  tone: Tone | "NONE",
): Kind {
  tones.set(object, tone);
  return object;
}

function findOwnTone(part: Part): Tone | "NONE" | undefined {
  for (let own: Object3D | null = part; own; own = own.parent) {
    const tone = tones.get(own);
    if (tone) return tone;
  }
  return undefined;
}

export interface FieldPlan {
  /**
   * Whether something is where the game takes place. The place is the middle of
   * a part and only valid during the call.
   */
  isInField(place: Vector3): boolean;
  /** What everything else looks like */
  readonly surroundings: Tone;
}

/**
 * Lets the surroundings of a field step back. Has to be called before anything of
 * the minigame is baked.
 * @param plan Without it, only whatever got a tone of its own steps back.
 * @returns what `Baker.bake` needs. Whatever got a tone of its own keeps it.
 */
export function emphasizeField(
  baker: Baker,
  plan?: FieldPlan,
): (part: Part) => Tone | undefined {
  baker.reserveQuietThings(mostQuietThings);
  const place = new Vector3();
  return (part) => {
    const own = findOwnTone(part);
    if (own || !plan) return own === "NONE" ? undefined : own;
    // Some are built where they belong, and their origin is somewhere else.
    part.geometry.boundingBox ?? part.geometry.computeBoundingBox();
    part.geometry.boundingBox?.getCenter(place);
    const isInField = plan.isInField(part.localToWorld(place));
    return isInField ? undefined : plan.surroundings;
  };
}
