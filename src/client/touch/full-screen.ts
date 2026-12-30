// Phones and tablets go to full screen on their own, everybody else can in the
// panel for the sound. Browsers only allow it right after a tap.

/** What it needs from the browser, so that tests can bring their own. */
export interface Display {
  /** Missing on iPhones, which only know it for films. */
  readonly enter: (() => Promise<void>) | undefined;
  leave(): Promise<void>;
  isFull(): boolean;
  isTouch(): boolean;
  isHidden(): boolean;
  /** Turns the picture on its side. Not every browser can. */
  lockSideways(): Promise<void>;
  read(): string | null;
  write(value: string): void;
}

export class FullScreen {
  readonly #display: Display;
  readonly #listeners = new Set<() => void>();
  /** Whether the next tap leads there. */
  #isAutomatic: boolean;

  constructor(display: Display) {
    this.#display = display;
    this.#isAutomatic = display.isTouch() && display.read() !== "no";
  }

  get isPossible(): boolean {
    return this.#display.enter !== undefined;
  }

  get isFull(): boolean {
    return this.#display.isFull();
  }

  /** After every tap that is not about full screen itself. */
  tap(): void {
    if (this.#isAutomatic && !this.isFull) void this.#enter();
  }

  /** Somebody has decided, and that also counts for the next time. */
  toggle(): void {
    const isWanted = !this.isFull;
    this.#isAutomatic = isWanted && this.#display.isTouch();
    this.#display.write(isWanted ? "yes" : "no");
    void (isWanted ? this.#enter() : this.#leave());
  }

  /** Has to be called whenever the browser came back or went there. */
  notice(): void {
    // Whoever leaves with a gesture wants out, and no tap may pull them back. A
    // page in the background loses it without anybody wanting that.
    if (!this.isFull && !this.#display.isHidden()) this.#isAutomatic = false;
    for (const listener of this.#listeners) listener();
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  async #enter(): Promise<void> {
    try {
      await this.#display.enter?.();
      if (this.#display.isTouch()) await this.#display.lockSideways();
    } catch {
      // Not allowed here, and the game also works without it.
    }
  }

  async #leave(): Promise<void> {
    try {
      await this.#display.leave();
    } catch {
      // It was already gone.
    }
  }
}
