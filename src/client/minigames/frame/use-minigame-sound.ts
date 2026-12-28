import { useEffect, useState } from "react";
import {
  designsOf,
  findMusic,
  MinigameListener,
} from "../../sound/minigame-sounds.ts";
import {
  feedbackDesigns,
  FeedbackListener,
} from "../../sound/feedback-sounds.ts";
import { pageSound } from "../../sound/page-sound.ts";
import type { Play } from "./play.ts";
import { useMoment } from "./use-play.ts";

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
  const [feedbackListener] = useState(
    () =>
      new FeedbackListener({
        speaker: pageSound.mixer,
        own: play.own,
        findPan: (position) => listener.panOf(position),
      }),
  );
  useEffect(() => {
    listener.hasScene = hasScene;
  }, [listener, hasScene]);
  useEffect(
    () => pageSound.mixer.prepare([...designsOf(sounds), ...feedbackDesigns]),
    [sounds],
  );
  useEffect(
    () =>
      play.subscribe(() => {
        listener.hear(play.moment, performance.now());
        feedbackListener.hear(play.feedback);
      }),
    [play, listener, feedbackListener],
  );
  // The page notices the start signal a bit earlier than the server says so.
  const isPlaying = useMoment(play, ({ phase }) => phase === "PLAYING");
  useEffect(
    () => pageSound.mixer.requestMusic(findMusic(sounds, isPlaying)),
    [sounds, isPlaying],
  );
  return listener;
}
