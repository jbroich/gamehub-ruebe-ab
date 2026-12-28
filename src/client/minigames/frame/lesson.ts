import type { DemoPlay } from "./demo-play.ts";
import type { Play } from "./play.ts";

/** Builds what a play needs before anybody can see it. */
export interface Crew {
  /** Resolves at once if it is already there. */
  build(play: Play): Promise<void>;
  /** Throws away everything that was built for anything else. */
  keepOnly(play: Play): void;
}

/** What lies between the player and the picture while everything changes. */
export type Shutter = "OPEN" | "CLOSING" | "CLOSED" | "OPENING";

/** What the page has to show. Is replaced whenever any of it changes. */
export interface Staging {
  /** The example, for as long as it is on the page instead of the game. */
  readonly show: DemoPlay | undefined;
  /** What the television says while there is nothing on. */
  readonly card: "SOON" | "AGAIN" | undefined;
  readonly shutter: Shutter;
}

/** How a page looks that explains nothing, or nothing any longer. */
export const plainStaging: Staging = {
  show: undefined,
  card: undefined,
  shutter: "OPEN",
};

/** Building blocks the page, so whatever covers it has to be there before. */
const coverMs = 160;
/** A shorter break looks like a mistake. */
const shortestBreakMs = 900;
/** Have to be the same as in `lesson.css`. */
export const closingMs = 260;
export const openingMs = 320;
/** The first frames of a new picture are slow, and nobody has to see that. */
const hiddenFrames = 3;
/** Nobody may miss the start because of a picture that does not come. */
const longestClosedMs = 2200;

/**
 * Plays the example again and again until everybody is ready, and then changes to
 * the game. Prepares everything behind something that covers it. Knows neither
 * the page nor its clock.
 */
export class Lesson {
  readonly #game: Play;
  readonly #createShow: () => DemoPlay;
  readonly #listeners = new Set<() => void>();
  #staging: Staging;
  #crew: Crew | undefined;
  #now = 0;
  /** Since when the card or the shutter is like this. */
  #since = 0;
  #isBuilding = false;
  /** Whether what the card or the shutter covers is finished. */
  #isBuilt = false;
  #framesLeft = 0;
  #reportFrame: (() => void) | undefined;

  constructor(options: { game: Play; createShow: () => DemoPlay }) {
    this.#game = options.game;
    this.#createShow = options.createShow;
    this.#staging = {
      show: options.createShow(),
      card: "SOON",
      shutter: "OPEN",
    };
  }

  get staging(): Staging {
    return this.#staging;
  }

  /** What belongs into the picture right now. */
  get current(): Play {
    return this.#staging.show ?? this.#game;
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  /** Has to be called once the picture shows whatever is current. */
  employ(crew: Crew): void {
    this.#crew = crew;
    if (this.#staging.card === "SOON") this.#change({ card: undefined });
  }

  /** It is time for the game. */
  end(): void {
    if (this.#staging.show && this.#staging.shutter === "OPEN") {
      this.#change({ shutter: "CLOSING" });
    }
  }

  /** Has to be called for every frame. */
  advance(now: number): void {
    const elapsed = Math.max(0, now - this.#now);
    this.#now = now;
    const { show, card, shutter } = this.#staging;
    if (show && !card) show.advance(elapsed / 1000);
    if (shutter !== "OPEN") this.#moveShutter(shutter);
    else if (card === "AGAIN") this.#takeBreak();
    else if (show?.isOver) this.#change({ card: "AGAIN" });
    this.#reportFrame?.();
    this.#reportFrame = undefined;
  }

  #moveShutter(shutter: Shutter): void {
    const age = this.#now - this.#since;
    if (shutter === "CLOSING" && age >= closingMs) {
      this.#change({ shutter: "CLOSED", show: undefined, card: undefined });
      this.#build([this.#game]);
    }
    if (shutter === "CLOSED") {
      if (this.#isBuilt) this.#framesLeft--;
      if (this.#framesLeft > 0 && age < longestClosedMs) return;
      this.#change({ shutter: "OPENING" });
    }
    if (shutter === "OPENING" && age >= openingMs) {
      this.#crew?.keepOnly(this.#game);
      this.#change({ shutter: "OPEN" });
    }
  }

  #takeBreak(): void {
    const age = this.#now - this.#since;
    if (!this.#isBuilding && !this.#isBuilt && age >= coverMs) {
      const show = this.#createShow();
      // Once is enough for the game, and then it is there when everybody is
      // ready. Nobody notices that this break takes longer.
      this.#build([show, this.#game], () => {
        this.#staging = { ...this.#staging, show };
        this.#tell();
      });
    }
    if (this.#isBuilt) this.#framesLeft--;
    const isReady = this.#isBuilt && this.#framesLeft <= 0;
    if (isReady && age >= shortestBreakMs) this.#change({ card: undefined });
  }

  #build(plays: readonly Play[], finish = () => {}): void {
    const { shutter } = this.#staging;
    this.#isBuilding = true;
    const run = async (): Promise<void> => {
      for (const play of plays) {
        // In between, the page can react to whoever has just become ready.
        await this.#waitForFrame();
        await this.#crew?.build(play);
      }
      // In the meantime, everybody may have become ready.
      if (this.#staging.shutter !== shutter) return;
      finish();
      this.#isBuilding = false;
      this.#isBuilt = this.#crew !== undefined;
    };
    void run();
  }

  #waitForFrame(): Promise<void> {
    return new Promise((resolve) => {
      this.#reportFrame = resolve;
    });
  }

  #change(changes: Partial<Staging>): void {
    this.#staging = { ...this.#staging, ...changes };
    this.#since = this.#now;
    this.#isBuilding = this.#isBuilt = false;
    this.#framesLeft = hiddenFrames;
    this.#tell();
  }

  #tell(): void {
    for (const listener of [...this.#listeners]) listener();
  }
}
