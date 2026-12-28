import type { SoundDesign } from "../design.ts";
import { materials } from "../materials.ts";
import type { Studio, Target } from "../studio.ts";

// Kresse through her megaphone. Nobody can understand a word, and nobody has
// to: the words are in her speech bubble.

/** A small horn with a cheap speaker, turned up too far. */
function throughMegaphone(studio: Studio): Target {
  const horn = studio.filter(
    "bandpass",
    1450,
    0.8,
    studio.filter("highpass", 480),
  );
  return studio.dirt(5, horn);
}

/** What the mouth does with the voice: two pitches that ring along. */
const vowels = {
  a: [850, 1350],
  e: [520, 2050],
  i: [380, 2450],
  o: [560, 950],
  u: [430, 780],
} as const;
export type Vowel = keyof typeof vowels;

/** Low, for somebody who has been shouting for thirty years. */
const voicePitch = 205;

function designSyllable(vowel: Vowel): SoundDesign {
  return {
    name: `megaphone ${vowel}`,
    seconds: 0.19,
    // Behind the music and far behind whatever matters.
    level: "ACTION",
    build(studio) {
      const megaphone = throughMegaphone(studio);
      const volume = [
        [0, 0.02],
        [0.018, 0.8],
        [0.1, 0.6],
        [0.17, 0],
      ] as const;
      // A voice with gravel in it
      const throat = studio.flutter(34, 0.55, megaphone, "triangle");
      for (const [index, formant] of vowels[vowel].entries()) {
        studio.tone({
          pitch: [
            [0, voicePitch * 1.12],
            [0.05, voicePitch],
            [0.17, voicePitch * 0.88],
          ],
          shape: "sawtooth",
          volume: volume.map(
            ([at, loud]) => [at, loud * (index ? 0.7 : 1)] as const,
          ),
          into: studio.filter("bandpass", formant, 4.5, throat),
        });
      }
      studio.noise({
        volume: [
          [0, 0.12],
          [0.03, 0.05],
          [0.16, 0],
        ],
        into: studio.filter("bandpass", 1900, 1.2, megaphone),
      });
    },
  };
}

export const syllables: Readonly<Record<Vowel, SoundDesign>> = {
  a: designSyllable("a"),
  e: designSyllable("e"),
  i: designSyllable("i"),
  o: designSyllable("o"),
  u: designSyllable("u"),
};

/** She presses the button, and the thing hums before she says anything. */
export const megaphoneOn: SoundDesign = {
  name: "megaphone on",
  seconds: 0.16,
  level: "ACTION",
  build(studio) {
    const megaphone = throughMegaphone(studio);
    studio.strike(materials.bone, { pitch: 1500, force: 0.7, into: megaphone });
    studio.noise({
      at: 0.01,
      volume: [
        [0, 0.05],
        [0.03, 0.12],
        [0.13, 0],
      ],
      into: studio.filter("bandpass", 2300, 3, megaphone),
    });
  },
};

export const megaphoneOff: SoundDesign = {
  name: "megaphone off",
  seconds: 0.12,
  level: "ACTION",
  build(studio) {
    const megaphone = throughMegaphone(studio);
    studio.strike(materials.bone, { pitch: 1050, force: 0.7, into: megaphone });
    studio.strike(materials.bone, {
      at: 0.035,
      pitch: 1300,
      force: 0.4,
      into: megaphone,
    });
  },
};

export const hostDesigns: readonly SoundDesign[] = [
  megaphoneOn,
  ...Object.values(syllables),
  megaphoneOff,
];
