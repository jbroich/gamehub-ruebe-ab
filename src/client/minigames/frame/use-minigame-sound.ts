import { useEffect, useState } from "react";
import { designsOf, MinigameListener } from "../../sound/minigame-sounds.ts";
import { pageSound } from "../../sound/page-sound.ts";
import type { Play } from "./play.ts";

/**
 * Lets a minigame be heard for as long as the calling component is on the page.
 * @param characters Who takes part, in the order of the pawns.
 * @param hasScene Whether there are feet that say when they come down.
 */
export function useMinigameSound(
  play: Play,
  characters: readonly number[],
  hasScene: boolean,
): MinigameListener {
  const { sounds } = play.round;
  const [listener] = useState(
    () =>
      new MinigameListener({
        speaker: pageSound.mixer,
        game: sounds,
        own: play.own,
        characters,
      }),
  );
  useEffect(() => {
    listener.hasScene = hasScene;
  }, [listener, hasScene]);
  useEffect(() => pageSound.mixer.prepare(designsOf(sounds)), [sounds]);
  useEffect(
    () => play.subscribe(() => listener.hear(play.moment, performance.now())),
    [play, listener],
  );
  return listener;
}
