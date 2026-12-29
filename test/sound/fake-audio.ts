import type { SoundDesign } from "../../src/client/sound/design.ts";
import type { Samples } from "../../src/client/sound/recording.ts";
import type {
  KeepOptions,
  PlayOptions,
  Speaker,
} from "../../src/client/sound/speaker.ts";

/** Writes down what would be heard. */
export class FakeSpeaker implements Speaker {
  readonly played: { name: string; options: PlayOptions }[] = [];
  readonly kept: { name: string; options: KeepOptions }[] = [];
  /** Every one that was ever used. */
  readonly designs = new Set<SoundDesign>();

  play(design: SoundDesign, options: PlayOptions = {}): void {
    expectToBePlayable(design, options);
    this.designs.add(design);
    this.played.push({ name: design.name, options });
  }

  keep(design: SoundDesign, options: KeepOptions = {}): void {
    expectToBePlayable(design, options);
    this.designs.add(design);
    this.kept.push({ name: design.name, options });
  }

  /** What was played since the last time. */
  take(): string[] {
    return this.played.splice(0).map(({ name }) => name);
  }
}

/** A real browser refuses everything else, and the sound is missing. */
function expectToBePlayable(design: SoundDesign, options: PlayOptions): void {
  for (const [name, value] of Object.entries(options)) {
    if (value === undefined || Number.isFinite(value)) continue;
    throw new Error(`${design.name} cannot have a ${name} of ${value}`);
  }
}

type ParamEvent =
  | { type: "SET"; at: number; value: number }
  | { type: "APPROACH"; at: number; value: number; rate: number };

/** Follows its events like a real one, as far as the mixer uses them. */
class FakeParam {
  #start: number;
  #events: ParamEvent[] = [];
  readonly #now: () => number;

  constructor(value: number, now: () => number) {
    this.#start = value;
    this.#now = now;
  }

  get value(): number {
    return this.valueAt(this.#now());
  }

  set value(value: number) {
    this.#start = value;
  }

  get eventCount(): number {
    return this.#events.length;
  }

  valueAt(time: number): number {
    let value = this.#start;
    for (const [index, event] of this.#events.entries()) {
      if (event.at > time) break;
      const until = Math.min(time, this.#events[index + 1]?.at ?? Infinity);
      value =
        event.type === "SET"
          ? event.value
          : event.value +
            (value - event.value) * Math.exp((event.at - until) / event.rate);
    }
    return value;
  }

  setValueAtTime(value: number, at: number): void {
    this.#add({ type: "SET", at, value });
  }

  setTargetAtTime(value: number, at: number, rate: number): void {
    this.#add({ type: "APPROACH", at, value, rate });
  }

  cancelScheduledValues(from: number): void {
    this.#events = this.#events.filter(({ at }) => at < from);
  }

  #add(event: ParamEvent): void {
    // Browsers do the same, and whatever comes after it never happens.
    if (
      !Object.values(event).every(
        (one) => one === event.type || Number.isFinite(one),
      )
    ) {
      throw new TypeError("The provided double value is non-finite.");
    }
    this.#events.push(event);
    this.#events.sort((one, other) => one.at - other.at);
  }
}

export class FakeNode {
  readonly inputs = new Set<FakeNode>();
  readonly #targets = new Set<FakeNode>();

  connect(target: FakeNode): FakeNode {
    this.#targets.add(target);
    target.inputs.add(this);
    return target;
  }

  disconnect(): void {
    for (const target of this.#targets) target.inputs.delete(this);
    this.#targets.clear();
  }
}

export class FakeGain extends FakeNode {
  readonly gain: FakeParam;
  constructor(now: () => number) {
    super();
    this.gain = new FakeParam(1, now);
  }
}

class FakePanner extends FakeNode {
  readonly pan: FakeParam;
  constructor(now: () => number) {
    super();
    this.pan = new FakeParam(0, now);
  }
}

export class FakeSource extends FakeNode {
  buffer: { duration: number } | null = null;
  loop = false;
  loopStart = 0;
  loopEnd = 0;
  onended: (() => void) | undefined;
  startsAt = Infinity;
  stopsAt = Infinity;
  readonly playbackRate: FakeParam;
  readonly #now: () => number;

  constructor(now: () => number) {
    super();
    this.#now = now;
    this.playbackRate = new FakeParam(1, now);
  }

  start(at = this.#now()): void {
    this.startsAt = at;
  }

  stop(at: number): void {
    this.stopsAt = at;
  }

  get endsAt(): number {
    const { value } = this.playbackRate;
    const length = this.loop ? Infinity : (this.buffer?.duration ?? 0) / value;
    return Math.min(this.stopsAt, this.startsAt + length);
  }
}

/** An audio context whose time only passes when a test says so. */
export class FakeAudioContext {
  readonly sampleRate = 1000;
  readonly destination = new FakeNode();
  readonly sources: FakeSource[] = [];
  currentTime = 0;
  /** After the player pressed something, browsers start a new one at once. */
  state: "suspended" | "running" = "running";
  readonly #now = () => this.currentTime;

  async resume(): Promise<void> {
    this.state = "running";
  }

  async suspend(): Promise<void> {
    this.state = "suspended";
  }

  createGain = () => new FakeGain(this.#now);
  createStereoPanner = () => new FakePanner(this.#now);
  createDynamicsCompressor = () =>
    Object.assign(new FakeNode(), {
      threshold: new FakeParam(0, this.#now),
      knee: new FakeParam(0, this.#now),
      ratio: new FakeParam(0, this.#now),
      attack: new FakeParam(0, this.#now),
      release: new FakeParam(0, this.#now),
    });

  createWaveShaper = () => Object.assign(new FakeNode(), { curve: null });
  createConvolver = () => Object.assign(new FakeNode(), { buffer: null });
  createBiquadFilter = () =>
    Object.assign(new FakeNode(), {
      type: "lowpass",
      frequency: new FakeParam(350, this.#now),
      Q: new FakeParam(1, this.#now),
      gain: new FakeParam(0, this.#now),
    });

  createBufferSource(): FakeSource {
    const source = new FakeSource(this.#now);
    this.sources.push(source);
    return source;
  }

  createBuffer(_: number, length: number, sampleRate: number) {
    return { duration: length / sampleRate, copyToChannel() {} };
  }

  /** Lets time pass and ends whatever is over by then. */
  pass(seconds: number): void {
    if (this.state !== "running") return;
    this.currentTime += seconds;
    for (const source of this.sources.splice(0)) {
      if (source.endsAt > this.currentTime) this.sources.push(source);
      else source.onended?.();
    }
  }

  /** How many nodes the browser has to keep, because they lead to the speakers. */
  get nodeCount(): number {
    const known = new Set<FakeNode>([this.destination]);
    for (const node of known) {
      for (const input of node.inputs) known.add(input);
    }
    return known.size;
  }

  /** Whatever sounds right now, with everything on the way to the speakers. */
  volumeOf(source: FakeSource): number {
    const search = (node: FakeNode): number => {
      if (node === source) return 1;
      const volume = node instanceof FakeGain ? node.gain.value : 1;
      let sum = 0;
      for (const input of node.inputs) sum += search(input);
      return volume * sum;
    };
    return search(this.destination);
  }

  toContext(): AudioContext {
    return this as unknown as AudioContext;
  }
}

/** Takes the place of the browser, which no test in Node.js has. */
export const recordSilence = async (
  { seconds }: SoundDesign,
  sampleRate: number,
): Promise<readonly Samples[]> => [
  new Float32Array(Math.round(seconds * sampleRate)),
];
