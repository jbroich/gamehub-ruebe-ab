import { useEffect, useState } from "react";
import { designsOf, MinigameListener } from "../../sound/minigame-sounds.ts";
import {
  feedbackDesigns,
  FeedbackListener,
} from "../../sound/feedback-sounds.ts";
import { FinaleListener, finaleDesigns } from "../../sound/finale-sounds.ts";
import { stageMusic } from "../../sound/music/finale.ts";
import { findMusic, findStageMusic } from "../../sound/music/moods.ts";
import { pageSound } from "../../sound/page-sound.ts";
import { characterNameOf } from "../../characters.ts";
import type { FinaleShow } from "../finale/finale-show.ts";
import type { Play } from "./play.ts";
import { useMoment } from "./use-play.ts";

/**
 * Lets a minigame be heard for as long as the calling component is on the page.
 * @param game Its name on the server.
 * @param characters Who takes part, in the order of the pawns.
 * @param hasScene Whether there are feet that say when they come down.
 */
export function useMinigameSound(
  play: Play,
  game: string,
  show: FinaleShow,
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
  const [finaleListener] = useState(
    () =>
      new FinaleListener({
        speaker: pageSound.mixer,
        cast: characters.map(characterNameOf),
      }),
  );
  useEffect(() => {
    listener.hasScene = hasScene;
  }, [listener, hasScene]);
  useEffect(
    () =>
      pageSound.mixer.prepare([
        ...designsOf(sounds),
        ...feedbackDesigns,
        ...finaleDesigns,
      ]),
    [sounds],
  );
  useEffect(
    () =>
      play.subscribe(() => {
        if (show.moment) finaleListener.hear(show.moment);
        // Whatever still runs in the game is out of sight, and so out of hearing.
        if (show.hasReached("stageAt")) return;
        listener.hear(play.moment, performance.now());
        feedbackListener.hear(play.feedback);
      }),
    [play, show, listener, feedbackListener, finaleListener],
  );
  // The page notices the start signal a bit earlier than the server says so.
  const phase = useMoment(play, (moment) => moment.phase);
  // Counting down belongs to waiting, and must not start anything again.
  const stage = phase === "COUNTDOWN" ? "EXPLAINING" : phase;
  const isDecisive = useMoment(
    play,
    (moment) => play.round.isDecisive?.(moment) ?? false,
  );
  useEffect(
    () =>
      pageSound.mixer.requestMusic(
        findMusic(game, stage, play.moment.step, isDecisive),
      ),
    [play, game, stage, isDecisive],
  );
  // It has to begin with the picture, so nothing may be missing by then.
  useEffect(() => pageSound.mixer.prepareMusic(stageMusic), []);
  useEffect(() => {
    let leave: (() => void) | undefined;
    const stop = play.subscribe(() => {
      if (leave || !show.moment || !show.hasReached("stageAt")) return;
      leave = pageSound.mixer.requestMusic(
        findStageMusic(show.moment, play.own),
      );
    });
    return () => {
      stop();
      leave?.();
    };
  }, [play, show]);
  return listener;
}
