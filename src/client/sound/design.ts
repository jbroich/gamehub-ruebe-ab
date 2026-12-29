import type { Studio } from "./studio.ts";

/**
 * How loud a sound is compared to all others, in LUFS: the higher, the louder.
 * Whoever designs a sound only chooses one of these. Everything is measured and
 * brought to its level, so nobody has to hear it to get that right.
 */
export const levels = {
  /** Everybody has to notice it, whatever else is going on. Rarely. */
  SIGNAL: -15,
  /** What just happened, and what everybody is looking at. */
  EVENT: -19,
  /** What single figures do, often several times per second. */
  ACTION: -23,
  /** Steps and everything else that never stops. */
  DETAIL: -29,
  /** Machines and water in the background. */
  BACKGROUND: -32,
  /** Only for the instruments of the music, which is mixed on its own. */
  NOTE: -20,
} as const;
export type Level = keyof typeof levels;

/**
 * A sound as code. It is drawn once, as a recording that can be played as often
 * as needed. The same design always leads to the same recording.
 */
export interface SoundDesign {
  /** Tells the sounds apart for whoever measures them. */
  readonly name: string;
  /** Until it has faded away. Whatever is left then is cut off gently. */
  readonly seconds: number;
  readonly level: Level;
  /**
   * Goes round and round without a seam. Everything that repeats itself in it has
   * to fit into `seconds` a whole number of times.
   */
  readonly isLoop?: boolean;
  /** Once is enough, even if it belongs to several figures at the same moment. */
  readonly isImportant?: boolean;
  /** Puts it together. See `Studio` for what there is to work with. */
  build(studio: Studio): void;
}
