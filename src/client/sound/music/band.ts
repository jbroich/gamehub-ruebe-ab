import type { Library } from "../library.ts";
import type { Instrument } from "./instrument.ts";
import type { Note, Piece } from "./piece.ts";

/**
 * So far ahead, everything is already planned. Building a scene may block the
 * page for that long, and the music must not falter then.
 */
const headStartSeconds = 2.5;
/** Too short to notice, long enough for the first notes to be in time. */
const breathSeconds = 0.05;
const usualFadeSeconds = 0.6;

/** What should be played. Without a piece, it is quiet. */
export interface MusicRequest {
  readonly piece?: Piece;
  /** 1 is the usual one. */
  readonly volume?: number;
  /** Starts at the first bar and at once, instead of going on softly. */
  readonly isFromTheTop?: boolean;
}

interface Performance {
  readonly piece: Piece;
  readonly output: GainNode;
  readonly seats: Map<Instrument, AudioNode>;
  bar: number;
  barStartsAt: number;
}

/** Plays pieces, bar by bar, for as long as somebody calls `advance`. */
export class Band {
  readonly #context: BaseAudioContext;
  readonly #library: Library;
  readonly #output: AudioNode;
  #request: MusicRequest = {};
  #performance: Performance | undefined;
  /** They fade out, and then their nodes have to go. */
  #leaving: { output: GainNode; until: number }[] = [];
  /** Where a piece goes on that was interrupted. */
  readonly #bookmarks = new Map<Piece, number>();

  constructor(context: BaseAudioContext, library: Library, output: AudioNode) {
    this.#context = context;
    this.#library = library;
    this.#output = output;
  }

  /** May be called again with the same piece, to change how loud it is. */
  async play(request: MusicRequest): Promise<void> {
    this.#request = request;
    const { piece, volume = 1, isFromTheTop = false } = request;
    if (piece && piece === this.#performance?.piece && !isFromTheTop) {
      const { gain } = this.#performance.output;
      gain.setTargetAtTime(volume, this.#context.currentTime, 0.2);
      return;
    }
    this.#leave(isFromTheTop ? breathSeconds : usualFadeSeconds);
    if (!piece) return;
    const designs = piece.instruments.flatMap(({ designs }) => designs);
    await Promise.all(designs.map((design) => this.#library.load(design)));
    // Recording takes a moment, and meanwhile something else may be wanted.
    if (this.#request !== request) return;
    this.#begin(piece, volume, isFromTheTop);
  }

  #begin(piece: Piece, volume: number, isFromTheTop: boolean): void {
    const now = this.#context.currentTime;
    const output = this.#context.createGain();
    output.gain.value = isFromTheTop ? volume : 0;
    if (!isFromTheTop) {
      output.gain.setTargetAtTime(volume, now, usualFadeSeconds);
    }
    output.connect(this.#output);
    this.#performance = {
      piece,
      output,
      seats: new Map(),
      bar: isFromTheTop ? 0 : (this.#bookmarks.get(piece) ?? 0),
      barStartsAt: now + breathSeconds,
    };
    this.advance();
  }

  #leave(seconds: number): void {
    const performance = this.#performance;
    if (!performance) return;
    this.#performance = undefined;
    const now = this.#context.currentTime;
    const { piece, output, bar } = performance;
    // Whatever is planned but was not heard yet comes again.
    this.#bookmarks.set(piece, Math.max(0, bar - 1));
    output.gain.cancelScheduledValues(now);
    output.gain.setTargetAtTime(0, now, seconds / 4);
    this.#leaving.push({ output, until: now + 2 * seconds });
  }

  /** Has to be called several times per second. Plans what comes next. */
  advance(): void {
    const now = this.#context.currentTime;
    for (const { output, until } of this.#leaving) {
      if (now >= until) output.disconnect();
    }
    this.#leaving = this.#leaving.filter(({ until }) => now < until);
    const performance = this.#performance;
    if (!performance) return;
    const { piece } = performance;
    // The page was blocked for too long. Catching up would be a mess.
    performance.barStartsAt = Math.max(performance.barStartsAt, now);
    while (
      performance.bar < (piece.barCount ?? Infinity) &&
      performance.barStartsAt < now + headStartSeconds
    ) {
      const secondsPerBeat = 60 / piece.tempoAt(performance.bar);
      for (const note of piece.compose(performance.bar)) {
        this.#playNote(performance, note, secondsPerBeat);
      }
      performance.barStartsAt += piece.beatsPerBar * secondsPerBeat;
      performance.bar++;
    }
  }

  #playNote(
    { output, seats, barStartsAt }: Performance,
    { at, beats, instrument, pitch, volume }: Note,
    secondsPerBeat: number,
  ): void {
    const { design, speed } = instrument.find(pitch);
    const recording = this.#library.find(design);
    if (!recording) return;
    const startsAt = barStartsAt + at * secondsPerBeat;
    const source = this.#context.createBufferSource();
    source.buffer = recording;
    source.playbackRate.value = speed;
    const gain = this.#context.createGain();
    gain.gain.value = volume;
    source.connect(gain).connect(this.#seatOf(instrument, seats, output));
    source.onended = () => gain.disconnect();
    source.start(startsAt);
    const { release } = instrument;
    if (release === undefined) return;
    const endsAt = startsAt + beats * secondsPerBeat;
    gain.gain.setTargetAtTime(0, endsAt, release / 5);
    source.stop(endsAt + release);
  }

  #seatOf(
    instrument: Instrument,
    seats: Map<Instrument, AudioNode>,
    output: AudioNode,
  ): AudioNode {
    const known = seats.get(instrument);
    if (known) return known;
    const seat = this.#context.createStereoPanner();
    seat.pan.value = instrument.pan;
    seat.connect(output);
    seats.set(instrument, seat);
    return seat;
  }
}
