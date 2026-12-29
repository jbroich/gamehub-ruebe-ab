// Sine and cosine that come out the same everywhere. Every browser may round the
// last digit of `Math.sin` differently, and a page that simulates a tower for
// seconds would drift away from the server. Adding and multiplying are exact.

/** Of an angle in full turns, so 0.25 is the highest point. Off by 0.1 % at most. */
export function sineOfTurns(turns: number): number {
  const place = turns - Math.floor(turns) - 0.5;
  const parabola = -8 * place * (1 - 2 * Math.abs(place));
  return parabola + 0.225 * (parabola * Math.abs(parabola) - parabola);
}

/** Of an angle in radians that is not far from 0, like anything that leans. */
export function sineOf(angle: number): number {
  const square = angle * angle;
  return angle * (1 - (square / 6) * (1 - square / 20));
}

/** See `sineOf`. */
export function cosineOf(angle: number): number {
  const square = angle * angle;
  return 1 - (square / 2) * (1 - (square / 12) * (1 - square / 30));
}

/** Of an angle in full turns, see `sineOfTurns`. */
export function cosineOfTurns(turns: number): number {
  return sineOfTurns(turns + 0.25);
}
