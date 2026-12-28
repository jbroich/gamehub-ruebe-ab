/** One coin on its way to a card. It is worth exactly one. */
export interface CoinFlight {
  /** The position of whoever pays. Without one, it comes from the podium. */
  readonly from?: number;
  readonly to: number;
  /** In seconds since the coins began to fly. */
  readonly startsAt: number;
  readonly landsAt: number;
  /** To which side it goes on its way, from -1 to 1. */
  readonly swerve: number;
}

const flightSeconds = 0.5;

/**
 * Whoever gets more has to wait longer for the last one, and hears more of them.
 * @param prizes By the position of the pawns, less than nothing for who pays.
 */
export function planCoins(
  prizes: readonly number[],
  payingSeconds: number,
): CoinFlight[] {
  const payer = prizes.findIndex((prize) => prize < 0);
  const mostGaps = Math.max(1, ...prizes.map((prize) => prize - 1));
  const gap = Math.max(0, payingSeconds - flightSeconds) / mostGaps;
  return prizes.flatMap((prize, to) =>
    Array.from({ length: Math.max(0, prize) }, (_, index): CoinFlight => ({
      ...(payer >= 0 && { from: payer }),
      to,
      startsAt: index * gap,
      landsAt: index * gap + flightSeconds,
      swerve: Math.sin(index * 2.4 + to),
    })),
  );
}

/**
 * What somebody has got by now, or lost. A coin counts once it lands, and is gone
 * once it leaves.
 */
export function countPaid(
  coins: readonly CoinFlight[],
  position: number,
  seconds: number,
): number {
  let paid = 0;
  for (const { from, to, startsAt, landsAt } of coins) {
    if (to === position && landsAt <= seconds) paid++;
    if (from === position && startsAt <= seconds) paid--;
  }
  return paid;
}
