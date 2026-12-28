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
  /**
   * How many recordings there are of the same note, no two of them alike.
   * Otherwise, a note that comes twice in a row sounds like a machine.
   */
  readonly takes?: number;
  /**
   * In hertz, how bright it is with usual force. Whoever plays softly is also
   * duller, and that is what makes a ghost note one. Without it, only the volume
   * changes.
   */
  readonly brightness?: number;
  /** How much of it comes back from the walls, 1 is the usual share. */
  readonly room?: number;
  build(studio: Studio, frequency: number): void;
}

/** Somebody who plays in a piece. Every third note is recorded. */
export class Instrument {
  readonly name: string;
  readonly range: readonly [lowest: number, highest: number];
  readonly release: number | undefined;
  readonly pan: number;
  readonly brightness: number | undefined;
  readonly room: number;
  readonly designs: readonly SoundDesign[];
  readonly #takes: number;

  constructor(plan: InstrumentPlan) {
    const { name, seconds, range, release, pan = 0, build } = plan;
    const [lowest, highest] = range;
    this.name = name;
    this.range = range;
    this.release = release;
    this.pan = pan;
    this.brightness = plan.brightness;
    this.room = plan.room ?? 1;
    this.#takes = plan.takes ?? 1;
    const count = Math.floor((highest - lowest) / notesPerRecording) + 1;
    this.designs = Array.from({ length: count * this.#takes }, (_, index) => {
      const take = index % this.#takes;
      const note = lowest + Math.floor(index / this.#takes) * notesPerRecording;
      return {
        // Every name has its own random numbers.
        name: `${name} ${note}${take > 0 ? ` take ${take + 1}` : ""}`,
        seconds,
        level: "NOTE",
        build: (studio) => build(studio, frequencyOf(note)),
      };
    });
  }

  get isPercussion(): boolean {
    return this.range[0] === this.range[1];
  }

  /**
   * Which recording to play for a note, and how much faster.
   * @param turn Counts the notes, so that nobody plays the same one twice.
   */
  find(note: number, turn = 0): { design: SoundDesign; speed: number } {
    const [lowest, highest] = this.range;
    const wanted = Math.round((note - lowest) / notesPerRecording);
    const count = this.designs.length / this.#takes;
    const index = Math.min(count - 1, Math.max(0, wanted));
    const design = this.designs[index * this.#takes + (turn % this.#takes)];
    if (!design || note < lowest || note > highest) {
      throw new RangeError(`${this.name} cannot play ${note}`);
    }
    const recorded = lowest + index * notesPerRecording;
    return { design, speed: 2 ** ((note - recorded) / 12) };
  }
}
