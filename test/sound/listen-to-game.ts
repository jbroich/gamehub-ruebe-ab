import type { Moment } from "../../src/client/minigames/moment.ts";
import type { MinigameSounds } from "../../src/client/sound/minigame-sounds.ts";
import type { Pawn } from "../../src/shared/movement.ts";
import { FakeSpeaker } from "./fake-audio.ts";

/** So much later than the own figure, a page shows everybody else. */
const usualLead = 6;

/**
 * Shows a game one moment after the other, without its rules.
 * @returns a function that says what was heard in this moment, loops included:
 * by name, and with everything that says how it sounded.
 */
export function listenToGame(
  sounds: MinigameSounds,
  firstPawns: readonly Pawn[],
  own = 0,
) {
  const speaker = new FakeSpeaker();
  let before: Moment = {
    phase: "PLAYING",
    startsIn: 0,
    step: 0,
    seenStep: 0,
    pawns: firstPawns,
    winners: [],
  };
  /** @param changes `seenStep` follows `step` as on a page, if it is missing. */
  return (changes: Partial<Moment>) => {
    const step = changes.step ?? before.step;
    const seenStep = Math.max(0, step - usualLead);
    const now = { ...before, seenStep, ...changes };
    sounds.play(speaker, { now, before, own });
    before = now;
    const played = speaker.played.splice(0);
    const kept = speaker.kept.splice(0);
    return {
      played,
      kept,
      names: played.map(({ name }) => name),
      loops: kept.map(({ name }) => name),
    };
  };
}
