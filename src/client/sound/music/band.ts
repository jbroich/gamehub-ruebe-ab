import type { Library } from "../library.ts";
import type { Instrument } from "./instrument.ts";
import type { Note, Piece } from "./piece.ts";

/**
 * So far ahead, everything is already planned. Building a scene may block the
 * page for that long, and the music must not falter then.
 */
const headStartSeconds = 2.5;
/** Planning a whole bar at once would cost a frame, so it is spread out. */
const notesPerTurn = 10;
/** Whatever begins that soon cannot wait for the next turn. */
const urgentSeconds = 0.5;
/** Too short to notice, long enough for the first notes to be in time. */
const breathSeconds = 0.05;
const usualFadeSeconds = 0.6;

/** What should be played. Without a piece, it is quiet. */
export interface MusicRequest {
  readonly piece?: Piece;
  /** 1 is the usual one. */
  readonly volume?: number;
  /** Starts there and at once, instead of going on softly where it was. */
  readonly fromBar?: number;
  /** Goes before all others that are not, no matter who asked last. */
  readonly isInFront?: boolean;
}

interface PlannedNote {
  readonly note: Note;
  /** Both in seconds, on the clock of the context */
  readonly startsAt: number;
  readonly endsAt: number;
}

interface Performance {
  readonly piece: Piece;
  readonly output: GainNode;
  readonly seats: Map<Instrument, AudioNode>;
  /** In the order in which they begin */
  planned: PlannedNote[];
  /** The first one that is not planned yet */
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
    // Somebody else may have changed their mind, and nothing is to start again.
    if (request === this.#request) return;
    this.#request = request;
    const { piece, volume = 1, fromBar } = request;
    const isAtOnce = fromBar !== undefined;
    if (piece && piece === this.#performance?.piece && !isAtOnce) {
      const { gain } = this.#performance.output;
      gain.setTargetAtTime(volume, this.#context.currentTime, 0.2);
      return;
    }
    this.#leave(isAtOnce ? breathSeconds : usualFadeSeconds);
    if (!piece) return;
    const designs = piece.instruments.flatMap(({ designs }) => designs);
    await Promise.all(designs.map((design) => this.#library.load(design)));
    // Recording takes a moment, and meanwhile something else may be wanted.
    if (this.#request !== request) return;
    this.#begin(piece, volume, fromBar);
  }

  #begin(piece: Piece, volume: number, fromBar?: number): void {
    const now = this.#context.currentTime;
    const output = this.#context.createGain();
    output.gain.value = fromBar === undefined ? 0 : volume;
    if (fromBar === undefined) {
      output.gain.setTargetAtTime(volume, now, usualFadeSeconds);
    }
    output.connect(this.#output);
    this.#performance = {
      piece,
      output,
      seats: new Map(),
      planned: [],
      bar: fromBar ?? this.#bookmarks.get(piece) ?? 0,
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
    this.#planBars(performance, now);
    for (let count = 0; ; count++) {
      const [next] = performance.planned;
      const headStart = count < notesPerTurn ? headStartSeconds : urgentSeconds;
      if (!next || next.startsAt >= now + headStart) return;
      performance.planned.shift();
      this.#playNote(performance, next);
    }
  }

  #planBars(performance: Performance, now: number): void {
    const { piece, planned } = performance;
    // The page was blocked for too long. Catching up would be a mess.
    performance.barStartsAt = Math.max(performance.barStartsAt, now);
    while (
      performance.bar < (piece.barCount ?? Infinity) &&
      performance.barStartsAt < now + headStartSeconds
    ) {
      const { bar, barStartsAt } = performance;
      const secondsPerBeat = 60 / piece.tempoAt(bar);
      const notes = piece.compose(bar).map((note) => {
        const startsAt = barStartsAt + note.at * secondsPerBeat;
        return {
          note,
          startsAt,
          endsAt: startsAt + note.beats * secondsPerBeat,
        };
      });
      planned.push(
        ...notes.sort((one, other) => one.startsAt - other.startsAt),
      );
      performance.barStartsAt += piece.beatsPerBar * secondsPerBeat;
      performance.bar++;
    }
  }

  #playNote(
    { output, seats }: Performance,
    { note, startsAt, endsAt }: PlannedNote,
  ): void {
    const { instrument, pitch, volume } = note;
    const { design, speed } = instrument.find(pitch);
    const recording = this.#library.find(design);
    // Whatever was missed while the page was blocked would all come at once.
    const isTooLate = startsAt < this.#context.currentTime - breathSeconds;
    if (!recording || isTooLate) return;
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
