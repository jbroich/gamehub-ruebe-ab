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

/** Everybody has a gait of their own, and nobody has to look to know who comes. */
export const steps: Readonly<Record<CharacterName, SoundDesign>> = {
  /** Every step is a decision. The street gives way, and gravel jumps. */
  KNARZ: createStep("Knarz", 0.34, (studio) => {
    // Overdriven, so that even small speakers tell how heavy he is.
    studio.tone({
      pitch: [
        [0, 150],
        [0.05, 74],
        [0.3, 48],
      ],
      volume: [
        [0, 0.2],
        [0.006, 1],
        [0.3, 0],
      ],
      into: studio.dirt(
        7,
        studio.filter("lowpass", 900, 0.7, studio.fader(0.5)),
      ),
    });
    studio.strike(materials.wood, { pitch: 215, force: 1, ringing: 0.7 });
    studio.noise({
      at: 0.015,
      volume: [
        [0, 0.9],
        [0.16, 0],
      ],
      into: studio.filter("bandpass", 1100, 0.6),
    });
  }),

  /** Always on the toes: two quick, dry taps with a scuff in between. */
  ZUNDER: createStep("Zunder", 0.13, (studio) => {
    studio.strike(materials.wood, { pitch: 420, force: 0.7, ringing: 0.4 });
    studio.noise({
      at: 0.012,
      volume: [
        [0, 0.05],
        [0.02, 0.5],
        [0.06, 0],
      ],
      into: studio.filter("bandpass", 3600, 1.4),
    });
    studio.strike(materials.wood, {
      at: 0.055,
      pitch: 520,
      force: 0.45,
      ringing: 0.35,
    });
  }),

  /** Leather soles, and the coat arrives a moment later. */
  BARON: createStep("Baron", 0.3, (studio) => {
    studio.strike(materials.wood, { pitch: 210, force: 0.55, ringing: 0.6 });
    studio.strike(materials.body, { at: 0.03, pitch: 130, force: 0.4 });
    studio.noise({
      at: 0.04,
      volume: [
        [0, 0.01],
        [0.09, 0.2],
        [0.25, 0],
      ],
      into: studio.filter(
        "bandpass",
        [
          [0, 700],
          [0.12, 1500],
          [0.28, 600],
        ],
        0.9,
      ),
    });
  }),

  /** Bones on asphalt, and never both of them at the same time. */
  SPLITTER: createStep("Splitter", 0.13, (studio) => {
    studio.strike(materials.bone, { pitch: 1150, force: 1 });
    studio.strike(materials.bone, { at: 0.028, pitch: 1480, force: 0.8 });
    studio.strike(materials.wood, { at: 0.03, pitch: 640, ringing: 0.3 });
    studio.strike(materials.bone, { at: 0.074, pitch: 980, force: 0.4 });
  }),

  /** Sensible heels, and a handbag full of things that are not. */
  LOCKE: createStep("Locke", 0.26, (studio) => {
    studio.strike(materials.bone, { pitch: 760, force: 0.9, ringing: 1.3 });
    studio.strike(materials.body, { pitch: 170, force: 0.5, ringing: 0.6 });
    for (const [at, pitch] of [
      [0.07, 2600],
      [0.09, 3300],
      [0.115, 2900],
    ] as const) {
      studio.strike(materials.coin, { at, pitch, force: 0.28, ringing: 0.7 });
    }
  }),

  /** Boots, and a chain that wants to be heard. */
  KOLBEN: createStep("Kolben", 0.3, (studio) => {
    studio.strike(materials.body, { pitch: 118, force: 0.8 });
    studio.strike(materials.wood, { pitch: 300, force: 0.5, ringing: 0.5 });
    for (let link = 0; link < 7; link++) {
      studio.strike(materials.coin, {
        at: 0.05 + link * 0.021 + studio.between(0, 0.01),
        pitch: studio.between(3600, 5200),
        force: 0.36 - link * 0.035,
        ringing: 0.45,
      });
    }
  }),
};
