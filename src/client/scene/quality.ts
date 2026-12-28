import { MathUtils } from "three";

/** Heights of the rendered picture in pixels, whatever the window is like. */
const lowest = 540;
const lowestWhenSlow = 720;
const highest = 2160;
/** The picture has no other smoothing, so it needs more pixels than shown. */
const leastPixelRatio = 1.6;

/** Slightly more than a frame at 60 per second takes. */
const slowFrameMs = 18.6;
/** Small steps would take too long to get from here to a smooth picture. */
const verySlowFrameMs = 75;

const measuredMs = 1200;
const measuredFrames = 4;
/** After a change, frames are slower at first and say nothing. */
const warmUpMs = 400;
const warmUpFrames = 3;
/** With each step, a slow computer renders so much less. */
const reduction = 0.84;
/** Longer breaks are no frames. The computer was asleep, for example. */
const longestFrameMs = 2500;

function medianOf(values: readonly number[]): number {
  return [...values].sort((a, b) => a - b)[values.length >> 1] ?? 0;
}

/**
 * Decides how many pixels are rendered. Slow computers get fewer of them, but
 * never less of the look: outlines, hatching and light always stay.
 */
export class QualityControl {
  /** The height with enough pixels for the stage, and the least one for it. */
  #full = lowestWhenSlow;
  #least = lowestWhenSlow;
  #scale = 1;
  #warmUp = { frames: 0, milliseconds: 0 };
  #frames: number[] = [];
  #usualHeight: number | undefined;

  /**
   * @param usualHeight What the scene before had to be content with. Without it,
   * every scene would start with too many pixels and be slow for seconds. It
   * begins a step above that, because not every scene is as much work.
   */
  constructor(usualHeight?: number) {
    this.#usualHeight = usualHeight;
  }

  /** How many rows of pixels to render. */
  get height(): number {
    return Math.round(this.#full * this.#scale);
  }

  /** For the scene after this one. Undefined if it could have every pixel. */
  get usualHeight(): number | undefined {
    return this.#scale < 1 ? this.height : undefined;
  }

  /** Whether there is nothing left to save. */
  get isLeast(): boolean {
    return this.#scale <= this.#least / this.#full;
  }

  /** Adjusts to the height of the stage on the page. */
  fit(stageHeight: number, pixelRatio: number): void {
    const wanted = stageHeight * Math.max(pixelRatio, leastPixelRatio);
    this.#full = MathUtils.clamp(wanted, lowest, highest);
    this.#least = Math.min(this.#full, lowestWhenSlow);
    const start = (this.#usualHeight ?? Infinity) / reduction / this.#full;
    this.#usualHeight = undefined;
    this.#rescale(Math.min(this.#scale, start));
  }

  /** Renders as few pixels as possible, without trying more first. */
  useLeast(): void {
    this.#rescale(0);
  }

  #rescale(scale: number): void {
    this.#scale = Math.max(scale, this.#least / this.#full);
    this.#frames = [];
    this.#warmUp = { frames: 0, milliseconds: 0 };
  }

  /**
   * Takes the time since the last frame.
   * @returns the frames per second, whenever enough of them came together.
   */
  addFrame(milliseconds: number): number | undefined {
    if (milliseconds > longestFrameMs || this.#isWarmingUp(milliseconds)) {
      return undefined;
    }
    this.#frames.push(milliseconds);
    const sum = this.#frames.reduce((total, frame) => total + frame, 0);
    if (sum < measuredMs || this.#frames.length < measuredFrames) {
      return undefined;
    }
    const framesPerSecond = (1000 * this.#frames.length) / sum;
    // A single hiccup must not cost resolution, so the median decides.
    const usualFrameMs = medianOf(this.#frames);
    this.#frames = [];
    if (usualFrameMs > verySlowFrameMs) this.#rescale(0);
    else if (usualFrameMs > slowFrameMs) this.#rescale(this.#scale * reduction);
    return framesPerSecond;
  }

  #isWarmingUp(milliseconds: number): boolean {
    const { frames, milliseconds: passed } = this.#warmUp;
    if (frames >= warmUpFrames && passed >= warmUpMs) return false;
    this.#warmUp = {
      frames: frames + 1,
      milliseconds: passed + milliseconds,
    };
    return true;
  }
}
