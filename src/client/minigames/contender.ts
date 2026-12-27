/** Somebody who takes part in a minigame. Always in the order of the pawns. */
export interface Contender {
  /** The seat at the board, which is how the server calls everybody. */
  readonly figure: number;
  readonly name: string;
  /** Who of the gang it is, by the position in `gang`. Only looks depend on it. */
  readonly character: number;
}
