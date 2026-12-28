import type { SoundDesign } from "./design.ts";
import {
  megaphoneOff,
  megaphoneOn,
  syllables,
  type Vowel,
} from "./effects/host.ts";

/** One sound out of the megaphone, in milliseconds after she raises it. */
export interface BabbleSound {
  readonly at: number;
  readonly design: SoundDesign;
  readonly pitch: number;
  readonly volume: number;
}

export interface Babble {
  readonly sounds: readonly BabbleSound[];
  /** Her mouth moves in between. */
  readonly talksFrom: number;
  readonly talksUntil: number;
}

const firstSyllableMs = 130;
const syllableMs = 128;
/** What it takes longer after a word, a comma and a sentence. */
const pauses = { word: 30, comma: 90, sentence: 170 } as const;
/** She belongs behind everything that matters. */
const volume = 0.8;

const vowelOf: Readonly<Record<string, Vowel>> = {
  a: "a",
  ä: "e",
  e: "e",
  i: "i",
  y: "i",
  ü: "i",
  o: "o",
  ö: "o",
  u: "u",
};

/**
 * Turns a line into the noise she makes: one syllable for every group of vowels,
 * so that it is as long as the words and has their rhythm. The same line always
 * sounds the same.
 */
export function planBabble(text: string): Babble {
  const sounds: BabbleSound[] = [
    { at: 0, design: megaphoneOn, pitch: 1, volume },
  ];
  let at = firstSyllableMs;
  for (const sentence of text.match(/[^.!?]+[.!?]*/g) ?? []) {
    const isLoud = sentence.includes("!");
    const isQuestion = sentence.includes("?");
    const words = sentence.split(/\s+/).filter(Boolean);
    words.forEach((word, position) => {
      const progress = words.length > 1 ? position / (words.length - 1) : 1;
      const melody = isQuestion
        ? 0.96 + 0.3 * progress ** 3
        : 1.1 - 0.2 * progress;
      const groups = word.toLowerCase().match(/[aäeiyüoöu]+/g) ?? [];
      groups.forEach((group, syllable) => {
        const vowel = vowelOf[group[0] ?? ""] ?? "e";
        const accent = syllable === 0 ? 1.06 : 0.97;
        sounds.push({
          at,
          design: syllables[vowel],
          pitch: melody * accent * (isLoud ? 1.09 : 1),
          volume: volume * (syllable === 0 ? 1 : 0.8),
        });
        at += syllableMs;
      });
      if (groups.length > 0) at += pauses.word;
      if (word.endsWith(",")) at += pauses.comma;
    });
    at += pauses.sentence;
  }
  const talksUntil = at - pauses.sentence;
  sounds.push({ at: talksUntil + 40, design: megaphoneOff, pitch: 1, volume });
  return { sounds, talksFrom: firstSyllableMs, talksUntil };
}

/** How long a bubble stays: as long as she talks, and as anybody reads. */
export function readingMs(text: string): number {
  return Math.max(planBabble(text).talksUntil + 900, 1500 + text.length * 42);
}
