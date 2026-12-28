import { Mixer } from "./mixer.ts";
import { musicFiles } from "./music/files.ts";
import { readVolumes, saveVolumes, type SoundSettings } from "./settings.ts";

/**
 * Browsers only allow a sound after one of these. Which of them counts depends
 * on the browser and on whether it was a finger, a mouse or a key.
 */
const gestures = ["pointerdown", "pointerup", "click", "keydown"] as const;

const findStore = (): Storage => localStorage;

/** The sound of the page together with what the player wants to hear of it. */
export class PageSound {
  readonly mixer: Mixer;
  #volumes: SoundSettings;
  readonly #listeners = new Set<() => void>();

  constructor(page: Window & typeof globalThis) {
    this.#volumes = readVolumes(findStore);
    this.mixer = new Mixer({
      createContext: () =>
        // Very old browsers have none, and then it is a silent game.
        "AudioContext" in page ? new page.AudioContext() : undefined,
      volumes: this.#volumes,
      now: () => performance.now(),
      musicFiles,
    });
    for (const gesture of gestures) {
      // First of all, so that the sound of this very press can be heard.
      page.addEventListener(gesture, () => this.#wake(page), {
        capture: true,
        passive: true,
      });
    }
    const { document } = page;
    const updateHidden = () => this.mixer.setHidden(document.hidden);
    document.addEventListener("visibilitychange", updateHidden);
    updateHidden();
  }

  /** Asking for sound too early only leads to a warning of the browser. */
  #wake({ navigator }: Window): void {
    // Some browsers do not know it, and there it does no harm to try.
    if (navigator.userActivation?.hasBeenActive === false) return;
    this.mixer.wake();
  }

  readonly readVolumes = (): SoundSettings => this.#volumes;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  change(changes: Partial<SoundSettings>): void {
    this.#volumes = { ...this.#volumes, ...changes };
    this.mixer.setVolumes(this.#volumes);
    saveVolumes(this.#volumes, findStore);
    for (const listener of this.#listeners) listener();
  }
}

/** There is only one page, so there is only one of these. */
export const pageSound = new PageSound(window);
