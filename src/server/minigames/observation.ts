import type { MinigameRules } from "../../shared/minigames/rules.ts";

/** What the page of one player gets to know about a game, besides its pawns. */
export interface Observation<Details, PrivateDetails> {
  readonly details: Details;
  readonly privateDetails: PrivateDetails;
}

/** Rules that also say of which kind their details are. */
export interface SecretiveRules<Details, PrivateDetails> extends MinigameRules {
  readonly details: Details;
  privateDetailsFor(position: number): PrivateDetails;
}

/**
 * The eyes of a bot. Whoever has to guess what the others are up to gets this
 * instead of the rules, so that it cannot calculate with a secret by accident.
 */
export function observeFrom<Details, PrivateDetails>(
  rules: SecretiveRules<Details, PrivateDetails>,
  position: number,
): () => Observation<Details, PrivateDetails> {
  return () => ({
    details: rules.details,
    privateDetails: rules.privateDetailsFor(position),
  });
}
