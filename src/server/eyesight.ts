/** Longer delays are only made up for in part, or the others would wait forever. */
export const longestLag = 15;
/**
 * One message may take so many steps longer than most of them. Less would cost
 * honest players a round whenever their connection hiccups.
 */
const tolerance = 6;
/**
 * How much more than the round trip an honest page may be behind. It shows the
 * others two steps late, so that there always is a next one to move towards, and
 * a bit more if messages arrive unevenly.
 */
const longestBuffer = 8;
/** One and a half seconds, because pages send one input for every step. */
const rememberedLags = 45;
/** Before that, nobody knows what is usual for a connection. */
const fewestLags = 10;

/**
 * Decides which step a page really saw when it sent an input. Everybody sees the
 * others in the past, whoever has a slow connection a bit further. Games that
 * compare who was faster have to count from what was visible, and only the page
 * knows that. So its word counts, but only as far as it is plausible:
 *
 * - It never goes back behind what it has already seen. Whoever reacts late and
 *   claims an early moment has said before that this moment is over.
 * - It is about as far behind as usual. Holding back a message until there is
 *   something to react to gains no more than the tolerance.
 * - It is not much further behind than the connection explains. Browsers answer
 *   the pings of a server on their own, so no page can slow them down.
 *
 * What remains: a page that pretends from the beginning to need the largest
 * buffer gains the steps it does not need, and one that holds back its messages
 * at the right moment gains the tolerance.
 */
export class Eyesight {
  readonly #lags: number[] = [];
  #latest = 0;

  /**
   * @param present The last step that is over on the server.
   * @param roundTrip In steps, if anybody has measured it.
   */
  judge(claimed: number, present: number, roundTrip = Infinity): number {
    const lag = present - claimed;
    const longest = Math.min(
      longestLag,
      roundTrip + longestBuffer,
      this.#findUsual() + tolerance,
    );
    const oldest = present - longest;
    this.#lags.push(lag);
    if (this.#lags.length > rememberedLags) this.#lags.shift();
    const plausible = Math.min(present, Math.max(claimed, oldest));
    this.#latest = Math.max(this.#latest, plausible);
    return this.#latest;
  }

  #findUsual(): number {
    if (this.#lags.length < fewestLags) return longestLag;
    const sorted = this.#lags.toSorted((one, other) => one - other);
    return sorted[sorted.length >> 1] ?? 0;
  }
}
