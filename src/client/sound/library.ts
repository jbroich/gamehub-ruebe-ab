import type { SoundDesign } from "./design.ts";
import { record, type Samples } from "./recording.ts";

export type Record = (
  design: SoundDesign,
  sampleRate: number,
) => Promise<Samples>;

interface Order {
  readonly design: SoundDesign;
  readonly finish: (recording: AudioBuffer | undefined) => void;
}

/** Keeps the recordings of all sounds that were ever needed. */
export class Library {
  readonly #context: BaseAudioContext;
  readonly #record: Record;
  readonly #recordings = new Map<SoundDesign, AudioBuffer>();
  readonly #orders = new Map<SoundDesign, Promise<AudioBuffer | undefined>>();
  /** One after the other, so that neither the page nor its sound falters. */
  readonly #waiting: Order[] = [];
  #isBusy = false;

  constructor(context: BaseAudioContext, recordDesign: Record = record) {
    this.#context = context;
    this.#record = recordDesign;
  }

  /** The recording, if it is ready. */
  find(design: SoundDesign): AudioBuffer | undefined {
    return this.#recordings.get(design);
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
      const samples = await this.#record(design, sampleRate);
      const recording = this.#context.createBuffer(
        1,
        samples.length,
        sampleRate,
      );
      recording.copyToChannel(samples, 0);
      this.#recordings.set(design, recording);
      return recording;
    } catch (error) {
      console.warn(`The sound ${design.name} is missing`, error);
      return undefined;
    }
  }
}
