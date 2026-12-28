import type { SoundDesign } from "./design.ts";

/** How to play a sound this time. Without any of it, it sounds as designed. */
export interface PlayOptions {
  /** 1 is as loud as its level says, 0.5 about half as loud. */
  readonly volume?: number;
  /** From -1, on the left, to 1, on the right. */
  readonly pan?: number;
  /** 2 is an octave higher and twice as fast. */
  readonly pitch?: number;
  /** In seconds from now on. More precise than waiting for a frame. */
  readonly delay?: number;
}

export interface KeepOptions extends Omit<PlayOptions, "delay"> {
  /** Lets the same design sound several times at once, such as six motors. */
  readonly voice?: number;
}

/** Whatever makes a sound goes through one of these. */
export interface Speaker {
  /** Plays a sound once. */
  play(design: SoundDesign, options?: PlayOptions): void;
  /**
   * Lets a loop sound for as long as this is called for every frame. Nobody has
   * to stop it: without the next call, it fades out by itself.
   */
  keep(design: SoundDesign, options?: KeepOptions): void;
}

/** Things on the edge of the picture are not to be heard on one side only. */
const widestPan = 0.75;

/**
 * How far left or right something sounds that is to be seen there.
 * @param x Compared to the middle, in meters
 * @param halfWidth How far it is to the edge of the picture
 */
export function panOf(x: number, halfWidth: number): number {
  return Math.min(1, Math.max(-1, x / halfWidth)) * widestPan;
}

/** Passes everything on, only quieter. */
export function softenSpeaker(speaker: Speaker, share: number): Speaker {
  const soften = <Options extends { readonly volume?: number }>(
    options?: Options,
  ) => ({ ...options, volume: (options?.volume ?? 1) * share });
  return {
    play: (design, options) => speaker.play(design, soften(options)),
    keep: (design, options) => speaker.keep(design, soften(options)),
  };
}
