import type { SoundDesign } from "./design.ts";
import type { Samples } from "./recording.ts";
import { recordOrLoad } from "./takes.ts";

/** @returns One or more versions of the sound. */
export type Record = (
  design: SoundDesign,
  sampleRate: number,
) => Promise<readonly Samples[]>;

interface Order {
  readonly design: SoundDesign;
  readonly finish: (recording: AudioBuffer | undefined) => void;
}

/** Keeps the recordings of all sounds that were ever needed. */
export class Library {
  readonly #context: BaseAudioContext;
  readonly #record: Record;
  /** The versions of every sound, the next one first. */
  readonly #recordings = new Map<SoundDesign, AudioBuffer[]>();
  readonly #orders = new Map<SoundDesign, Promise<AudioBuffer | undefined>>();
  /** One after the other, so that neither the page nor its sound falters. */
  readonly #waiting: Order[] = [];
  #isBusy = false;

  constructor(context: BaseAudioContext, recordDesign: Record = recordOrLoad) {
    this.#context = context;
    this.#record = recordDesign;
  }

  /** The recording, if it is ready. Its versions take turns. */
  find(design: SoundDesign): AudioBuffer | undefined {
    const versions = this.#recordings.get(design);
    const next = versions?.shift();
    if (next) versions?.push(next);
    return next;
  }

  /** @returns nothing if the sound could not be recorded. */
  load(
    design: SoundDesign,
    { isUrgent = false } = {},
  ): Promise<AudioBuffer | undefined> {
    const known = this.#orders.get(design);
    if (known) {
      const position = this.#waiting.findIndex(
        (order) => order.design === design,
      );
      if (isUrgent && position > 0) {
        this.#waiting.unshift(...this.#waiting.splice(position, 1));
      }
      return known;
    }
    const order = new Promise<AudioBuffer | undefined>((finish) => {
      if (isUrgent) this.#waiting.unshift({ design, finish });
      else this.#waiting.push({ design, finish });
    });
    this.#orders.set(design, order);
    void this.#work();
    return order;
  }

  async #work(): Promise<void> {
    if (this.#isBusy) return;
    this.#isBusy = true;
    for (let order = this.#waiting.shift(); order;) {
      const { design, finish } = order;
      finish(await this.#add(design));
      order = this.#waiting.shift();
    }
    this.#isBusy = false;
  }

  /** Never fails, because a missing sound is no reason to stop a game. */
  async #add(design: SoundDesign): Promise<AudioBuffer | undefined> {
    const { sampleRate } = this.#context;
    try {
      const versions = await this.#record(design, sampleRate);
      const recordings = versions.map((samples) => {
        const { length } = samples;
        const recording = this.#context.createBuffer(1, length, sampleRate);
        recording.copyToChannel(samples, 0);
        return recording;
      });
      this.#recordings.set(design, recordings);
      return recordings[0];
    } catch (error) {
      console.warn(`The sound ${design.name} is missing`, error);
      return undefined;
    }
  }
}
