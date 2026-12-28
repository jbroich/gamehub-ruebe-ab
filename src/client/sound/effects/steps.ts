import type { CharacterName } from "../../characters.ts";
import type { SoundDesign } from "../design.ts";
import { materials } from "../materials.ts";
import type { Studio } from "../studio.ts";

function createStep(
  name: string,
  seconds: number,
  build: (studio: Studio) => void,
): SoundDesign {
  return { name: `step of ${name}`, seconds, level: "DETAIL", build };
}

/**
 * Nothing is heard as often as steps, so all of them are dull thuds: whatever is
 * bright gets on the nerves after a minute. Only the rhythm and the weight tell
 * who comes.
 */
const muffle = (studio: Studio, frequency = 1300) =>
  studio.filter("lowpass", frequency, 0.6, studio.filter("lowpass", 2200, 0.6));

/** Everybody has a gait of their own, and nobody has to look to know who comes. */
export const steps: Readonly<Record<CharacterName, SoundDesign>> = {
  /** Every step is a decision, and the street gives way. */
  KNARZ: createStep("Knarz", 0.32, (studio) => {
    const into = muffle(studio, 1000);
    studio.tone({
      pitch: [
        [0, 130],
        [0.05, 72],
        [0.3, 48],
      ],
      volume: [
        [0, 0.2],
        [0.008, 1],
        [0.28, 0],
      ],
      into,
    });
    studio.strike(materials.wood, { pitch: 225, force: 0.6, into });
    studio.noise({
      at: 0.015,
      volume: [
        [0, 0.4],
        [0.14, 0],
      ],
      into: studio.filter("bandpass", 420, 0.6, into),
    });
  }),

  /** Always on the toes: two quick, light taps. */
  ZUNDER: createStep("Zunder", 0.16, (studio) => {
    const into = muffle(studio);
    studio.strike(materials.body, { pitch: 265, force: 0.6, into });
    studio.strike(materials.wood, { pitch: 320, force: 0.35, into });
    studio.strike(materials.body, { at: 0.06, pitch: 320, force: 0.4, into });
  }),

  /** Leather soles, and the coat arrives a moment later. */
  BARON: createStep("Baron", 0.3, (studio) => {
    const into = muffle(studio);
    studio.strike(materials.body, { pitch: 210, force: 0.6, into });
    studio.noise({
      at: 0.05,
      volume: [
        [0, 0.01],
        [0.08, 0.2],
        [0.23, 0],
      ],
      into: studio.filter("bandpass", 520, 0.7, into),
    });
  }),

  /** Loose boots on thin legs, and never both of them at the same time. */
  SPLITTER: createStep("Splitter", 0.18, (studio) => {
    const into = muffle(studio, 1400);
    studio.strike(materials.wood, { pitch: 365, force: 0.5, into });
    studio.strike(materials.body, { at: 0.035, pitch: 240, force: 0.5, into });
    studio.strike(materials.wood, { at: 0.085, pitch: 300, force: 0.3, into });
  }),

  /** Slippers that shuffle a little before they land. */
  LOCKE: createStep("Locke", 0.24, (studio) => {
    const into = muffle(studio);
    studio.noise({
      volume: [
        [0, 0.01],
        [0.05, 0.25],
        [0.1, 0],
      ],
      into: studio.filter("bandpass", 600, 0.7, into),
    });
    studio.strike(materials.body, { at: 0.07, pitch: 230, force: 0.6, into });
  }),

  /** Heavy boots, first the heel and then the rest. */
  KOLBEN: createStep("Kolben", 0.26, (studio) => {
    const into = muffle(studio);
    studio.strike(materials.body, { pitch: 165, force: 0.8, into });
    studio.strike(materials.wood, { at: 0.05, pitch: 265, force: 0.35, into });
  }),
};
