import type { PlayerView } from "../shared/messages.ts";

/**
 * Which of the gang a figure of the board or of a minigame is, by the position
 * in `gang`. Looks, names and colors depend on it, the rules never do.
 */
export function characterOf(
  players: readonly PlayerView[],
  figure: number,
): number {
  const player = players.find((other) => other.figure === figure);
  return player?.character ?? figure;
}
