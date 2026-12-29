import type { SoundDesign } from "../design.ts";
import type { Library } from "../library.ts";
import type { Instrument } from "./instrument.ts";
import type { Note, Piece, Urgency } from "./piece.ts";
import { buildRoom, recordClap, type Room } from "./room.ts";
import { type Tape, Tapes } from "./tapes.ts";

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
/** So long before the end, everybody has to hear that there is one. */
const urgentFromSeconds = 10;
/** How much of everybody goes to the walls, before `Instrument.room`. */
const usualRoom = 0.36;
/** How hard somebody usually plays. */
const usualForce = 0.8;
/** In seconds, how long a slide takes. */
const slideSeconds = 0.07;

/** Behind a closed door, only this much of a tape can be heard, in hertz. */
const doorFrequency = 620;
const openFrequency = 20_000;
/** How much faster a tape runs in the last seconds. One note higher as well. */
const urgentTapeSpeed = 1.06;

/** So many bars have to be recorded before the first one is heard. */
const barsInAdvance = 12;

/** What should be played. Without a piece, it is quiet. */
export interface MusicRequest {
  readonly piece?: Piece;
  /** 1 is the usual one. */
  readonly volume?: number;
  /** Starts there and at once, instead of going on softly where it was. */
  readonly fromBar?: number;
  /** Whether nobody has begun yet. Then the piece holds back. */
  readonly isWaiting?: boolean;
  /** How long it is needed. In the last ten seconds, it gets urgent. */
  readonly seconds?: number;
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
  readonly request: MusicRequest;
  /** How loud all of it is, after they have become a band. */
  readonly output: GainNode;
  readonly room: Room;
  readonly seats: Map<Instrument, AudioNode>;
  /** When it gets urgent, on the clock of the context. */
  readonly urgentAt: number;
  isUrgent: boolean;
  /** How many notes everybody has played, to change between recordings. */
  readonly turns: Map<Instrument, number>;
  /** In the order in which they begin */
  planned: PlannedNote[];
  /** The first one that is not planned yet */
  bar: number;
  barStartsAt: number;
}

/** A tape that runs. Its music is finished, so it needs no room and no glue. */
interface Playback {
  readonly piece: Piece;
  readonly source: AudioBufferSourceNode;
  readonly door: BiquadFilterNode;
  readonly output: GainNode;
  readonly tape: Tape;
  readonly startedAt: number;
}

/** Plays pieces, bar by bar, for as long as somebody calls `advance`. */
export class Band {
  readonly #context: BaseAudioContext;
  readonly #library: Library;
  readonly #output: AudioNode;
  #clap: AudioBuffer | undefined;
  readonly #tapes: Tapes;
  /** By the names of the pieces, where there is a file with music for them. */
  readonly #files: ReadonlyMap<string, string>;
  #request: MusicRequest = {};
  #performance: Performance | undefined;
  #playback: Playback | undefined;
  /** They fade out, and then their nodes have to go. */
  #leaving: { output: GainNode; until: number }[] = [];
  /** Where a piece goes on that was interrupted. */
  readonly #bookmarks = new Map<Piece, number>();
  /** The same for tapes, in seconds. */
  readonly #tapeBookmarks = new Map<Piece, number>();

  constructor(
    context: BaseAudioContext,
    library: Library,
    output: AudioNode,
    {
      files = new Map(),
      tapes = new Tapes(context),
    }: { files?: ReadonlyMap<string, string>; tapes?: Tapes } = {},
  ) {
    this.#context = context;
    this.#library = library;
    this.#output = output;
    this.#files = files;
    this.#tapes = tapes;
  }

  /** May be called again with the same piece, to change how loud it is. */
  async play(request: MusicRequest): Promise<void> {
    // Somebody else may have changed their mind, and nothing is to start again.
    if (request === this.#request) return;
    this.#request = request;
    const { piece, volume = 1, fromBar } = request;
    const isAtOnce = fromBar !== undefined;
    if (piece && piece === this.#playback?.piece && !isAtOnce) {
      this.#adjustPlayback(this.#playback, request);
      return;
    }
    const running = this.#performance;
    if (piece && piece === running?.piece && !isAtOnce) {
      running.output.gain.setTargetAtTime(
        volume * (piece.level ?? 1),
        this.#context.currentTime,
        0.2,
      );
      return;
    }
    this.#leave(isAtOnce ? breathSeconds : usualFadeSeconds);
    if (!piece) return;
    const file = this.#files.get(piece.name);
    const tape = file && (await this.#tapes.load(file));
    if (this.#request !== request) return;
    if (tape) return this.#startTape(piece, tape, request);
    const load = (designs: Iterable<SoundDesign>) =>
      Promise.all([...designs].map((design) => this.#library.load(design)));
    const fromHere = fromBar ?? this.#bookmarks.get(piece) ?? 0;
    await load(findFirstDesigns(piece, fromHere, request));
    // Whatever only comes later has time, and is ready long before that.
    void load(piece.instruments.flatMap(({ designs }) => designs));
    // Recording takes a moment, and meanwhile something else may be wanted.
    if (this.#request !== request) return;
    this.#begin(piece, request);
  }

  #begin(piece: Piece, request: MusicRequest): void {
    const { volume = 1, fromBar, seconds = Infinity } = request;
    const now = this.#context.currentTime;
    const output = this.#context.createGain();
    const level = volume * (piece.level ?? 1);
    output.gain.value = fromBar === undefined ? 0 : level;
    if (fromBar === undefined) {
      output.gain.setTargetAtTime(level, now, usualFadeSeconds);
    }
    output.connect(this.#output);
    this.#clap ??= recordClap(this.#context);
    this.#performance = {
      piece,
      request,
      output,
      room: buildRoom(this.#context, output, this.#clap),
      seats: new Map(),
      turns: new Map(),
      urgentAt: now + seconds - urgentFromSeconds,
      isUrgent: false,
      planned: [],
      bar: fromBar ?? this.#bookmarks.get(piece) ?? 0,
      barStartsAt: now + breathSeconds,
    };
    this.advance();
  }

  #startTape(piece: Piece, tape: Tape, request: MusicRequest): void {
    const { fromBar, seconds = Infinity } = request;
    const { currentTime: now } = this.#context;
    const source = this.#context.createBufferSource();
    source.buffer = tape.buffer;
    // A piece that ends does so on a tape as well.
    source.loop = piece.barCount === undefined;
    source.loopStart = tape.from;
    source.loopEnd = tape.until;
    const door = this.#context.createBiquadFilter();
    door.type = "lowpass";
    door.frequency.value = request.isWaiting ? doorFrequency : openFrequency;
    const output = this.#context.createGain();
    output.gain.value = 0;
    source.connect(door).connect(output).connect(this.#output);
    const at = this.#tapeBookmarks.get(piece) ?? 0;
    const offset = fromBar === undefined ? at : (piece.tapeFrom ?? 0);
    const startedAt = now + breathSeconds;
    source.start(startedAt, tape.from + offset);
    if (Number.isFinite(seconds)) {
      source.playbackRate.setTargetAtTime(
        urgentTapeSpeed,
        startedAt + Math.max(0, seconds - urgentFromSeconds),
        0.25,
      );
    }
    this.#playback = {
      piece,
      source,
      door,
      output,
      tape,
      startedAt: startedAt - offset,
    };
    this.#adjustPlayback(this.#playback, request);
  }

  #adjustPlayback(
    { door, output, tape, piece }: Playback,
    { volume = 1, isWaiting = false, fromBar }: MusicRequest,
  ): void {
    const { currentTime: now } = this.#context;
    const pace = fromBar === undefined ? 0.25 : breathSeconds / 4;
    const level = tape.level * (piece.tapeLevel ?? 1);
    output.gain.setTargetAtTime(volume * level, now, pace);
    const frequency = isWaiting ? doorFrequency : openFrequency;
    door.frequency.setTargetAtTime(frequency, now, 0.2);
  }

  #leaveTape(seconds: number): void {
    const playback = this.#playback;
    if (!playback) return;
    this.#playback = undefined;
    const { currentTime: now } = this.#context;
    const { piece, source, output, tape, startedAt } = playback;
    const length = tape.until - tape.from;
    this.#tapeBookmarks.set(piece, Math.max(0, now - startedAt) % length);
    output.gain.cancelScheduledValues(now);
    output.gain.setTargetAtTime(0, now, seconds / 4);
    source.stop(now + 2 * seconds);
    this.#leaving.push({ output, until: now + 2 * seconds });
  }

  #leave(seconds: number): void {
    this.#leaveTape(seconds);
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
      const { barStartsAt } = performance;
      if (!performance.isUrgent && barStartsAt >= performance.urgentAt) {
        performance.isUrgent = true;
        performance.bar = 0;
      }
      const { bar } = performance;
      const urgency = findUrgency(performance);
      const secondsPerBeat = 60 / piece.tempoAt(bar, urgency);
      const notes = piece.compose(bar, urgency).map((note) => {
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
    performance: Performance,
    { note, startsAt, endsAt }: PlannedNote,
  ): void {
    const { instrument, pitch, volume, force = usualForce, slide } = note;
    const turn = performance.turns.get(instrument) ?? 0;
    performance.turns.set(instrument, turn + 1);
    const { design, speed } = instrument.find(pitch, turn);
    const recording = this.#library.find(design);
    // Whatever was missed while the page was blocked would all come at once.
    const isTooLate = startsAt < this.#context.currentTime - breathSeconds;
    if (!recording || isTooLate) return;
    const source = this.#context.createBufferSource();
    source.buffer = recording;
    source.playbackRate.value = speed;
    if (slide) {
      const from = speed * 2 ** (slide / 12);
      source.playbackRate.setValueAtTime(from, startsAt);
      source.playbackRate.setTargetAtTime(speed, startsAt, slideSeconds / 3);
    }
    const gain = this.#context.createGain();
    gain.gain.value = volume;
    const { brightness } = instrument;
    let tone: AudioNode = source;
    if (brightness !== undefined) {
      const filter = this.#context.createBiquadFilter();
      filter.type = "lowpass";
      // Three octaves from the softest to the hardest note.
      const octaves = 3 * (force - usualForce);
      filter.frequency.value = Math.min(16_000, brightness * 2 ** octaves);
      filter.Q.value = 0.4;
      tone = source.connect(filter);
    }
    tone.connect(gain).connect(this.#seatOf(instrument, performance));
    source.onended = () => {
      gain.disconnect();
      tone.disconnect();
    };
    source.start(startsAt);
    const { release } = instrument;
    if (release === undefined) return;
    gain.gain.setTargetAtTime(0, endsAt, release / 5);
    source.stop(endsAt + release);
  }

  #seatOf(instrument: Instrument, { seats, room }: Performance): AudioNode {
    const known = seats.get(instrument);
    if (known) return known;
    const seat = this.#context.createStereoPanner();
    seat.pan.value = instrument.pan;
    seat.connect(room.direct);
    const send = this.#context.createGain();
    send.gain.value = usualRoom * instrument.room;
    seat.connect(send).connect(room.walls);
    seats.set(instrument, seat);
    return seat;
  }
}

function findUrgency({ request, isUrgent }: Performance): Urgency {
  if (request.isWaiting) return "WAITING";
  return isUrgent ? "URGENT" : "PLAYING";
}

/** All recordings that are needed soon, those of the first bar first. */
export function findFirstDesigns(
  piece: Piece,
  fromBar = 0,
  { isWaiting = false }: MusicRequest = {},
): Set<SoundDesign> {
  const designs = new Set<SoundDesign>();
  const turns = new Map<Instrument, number>();
  const last = Math.min(piece.barCount ?? Infinity, fromBar + barsInAdvance);
  for (let bar = fromBar; bar < last; bar++) {
    const notes = piece.compose(bar, isWaiting ? "WAITING" : "PLAYING");
    for (const { instrument, pitch } of notes) {
      const turn = turns.get(instrument) ?? 0;
      turns.set(instrument, turn + 1);
      designs.add(instrument.find(pitch, turn).design);
    }
  }
  return designs;
}
