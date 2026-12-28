/** From here on, a decision gets urgent. */
const lastSeconds = 4;

export interface Tick {
  /** Until it sounds, in milliseconds */
  readonly delayMs: number;
  /** What the countdown shows from then on. */
  readonly secondsLeft: number;
}

/** When the clock has to tick, so that it fits the numbers of the countdown. */
export function planTicks(remainingMs: number): Tick[] {
  const ticks: Tick[] = [];
  for (let secondsLeft = lastSeconds; secondsLeft > 0; secondsLeft--) {
    const delayMs = remainingMs - secondsLeft * 1000;
    if (delayMs >= 0) ticks.push({ delayMs, secondsLeft });
  }
  return ticks;
}

/** Every tick is a bit higher than the one before. */
export function pitchOf({ secondsLeft }: Tick): number {
  return 1 + (lastSeconds - secondsLeft) * 0.09;
}
