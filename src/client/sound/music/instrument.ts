import type { SoundDesign } from "../design.ts";
import { frequencyOf, type Studio } from "../studio.ts";

/** A recording can be played a bit higher or lower without sounding wrong. */
const notesPerRecording = 3;

export interface InstrumentPlan {
  readonly name: string;
  /** How long a note can be held at most. */
  readonly seconds: number;
  /** From the lowest to the highest note. Percussion has only one. */
  readonly range: readonly [lowest: number, highest: number];
  /** After a note was held long enough, it fades. Percussion just rings. */
  readonly release?: number;
  /** Where it sits, from -1, on the left, to 1, on the right. */
  readonly pan?: number;
  build(studio: Studio, frequency: number): void;
}

/** Somebody who plays in a piece. Every third note is recorded. */
export class Instrument {
  readonly name: string;
  readonly range: readonly [lowest: number, highest: number];
  readonly release: number | undefined;
  readonly pan: number;
  readonly designs: readonly SoundDesign[];

  constructor(plan: InstrumentPlan) {
    const { name, seconds, range, release, pan = 0, build } = plan;
    const [lowest, highest] = range;
    this.name = name;
    this.range = range;
    this.release = release;
    this.pan = pan;
    const count = Math.floor((highest - lowest) / notesPerRecording) + 1;
    this.designs = Array.from({ length: count }, (_, index) => {
      const note = lowest + index * notesPerRecording;
      return {
        name: `${name} ${note}`,
        seconds,
        level: "NOTE",
        build: (studio) => build(studio, frequencyOf(note)),
      };
    });
  }

  /** Which recording to play for a note, and how much faster. */
  find(note: number): { design: SoundDesign; speed: number } {
    const [lowest, highest] = this.range;
    const wanted = Math.round((note - lowest) / notesPerRecording);
    const index = Math.min(this.designs.length - 1, Math.max(0, wanted));
    const design = this.designs[index];
    if (!design || note < lowest || note > highest) {
      throw new RangeError(`${this.name} cannot play ${note}`);
    }
    const recorded = lowest + index * notesPerRecording;
    return { design, speed: 2 ** ((note - recorded) / 12) };
  }
}
