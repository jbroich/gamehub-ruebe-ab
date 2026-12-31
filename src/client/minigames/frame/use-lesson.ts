import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { isTouch } from "../../touch/use-touch.ts";
import type { ContestView } from "../../../shared/contest.ts";
import type { ExtraRoom } from "../../scene/minigame/minigame-camera.ts";
import type { MinigameSceneOptions } from "../../scene/minigame/minigame-scene.ts";
import type { Theater } from "../../scene/minigame/theater.ts";
import type { CreateScene } from "../../scene/stage.ts";
import {
  feedbackDesigns,
  FeedbackListener,
} from "../../sound/feedback-sounds.ts";
import { designsOf, MinigameListener } from "../../sound/minigame-sounds.ts";
import { pageSound } from "../../sound/page-sound.ts";
import { softenSpeaker } from "../../sound/speaker.ts";
import type { FinaleShow } from "../finale/finale-show.ts";
import type { Minigame } from "../minigame.ts";
import { castDemo } from "./cast.ts";
import { DemoPlay } from "./demo-play.ts";
import { Lesson, plainStaging, type Crew, type Staging } from "./lesson.ts";
import type { PlaceTag } from "./NameTags.tsx";
import type { Play } from "./play.ts";

/** Compared to the game. Whoever reads must not be shouted at. */
const demoVolume = 0.35;
const subscribeToNothing = () => () => {};
/** For whoever sees the flat picture, which needs no preparation. */
const idleCrew: Crew = { build: async () => {}, keepOnly() {} };

/** Whoever hears the examples. Every one of them is only played once. */
const listeners = new WeakMap<Play, MinigameListener>();

function createShow(
  minigame: Minigame,
  play: Play,
  characters: readonly number[],
): DemoPlay | undefined {
  const { demo } = minigame;
  if (!demo) return undefined;
  const show = new DemoPlay(minigame, demo, characters.length, play.own);
  const { mixer } = pageSound;
  const { own, feedback } = show;
  const { sounds } = show.round;
  const speaker = softenSpeaker(mixer, demoVolume);
  const listener = new MinigameListener({
    speaker,
    game: sounds,
    own,
    characters: castDemo(characters, play.own, own),
  });
  const feedbackListener = new FeedbackListener({
    speaker,
    own,
    findPan: (position) => listener.panOf(position),
  });
  mixer.prepare([...designsOf(sounds), ...feedbackDesigns]);
  listeners.set(show, listener);
  show.subscribe(() => {
    listener.hear(show.moment, performance.now());
    feedbackListener.hear(feedback);
  });
  return show;
}

/**
 * Shows an example for as long as the game is explained, and changes to the game
 * afterwards. Without an example, it only shows the game.
 */
export function useLesson(
  minigame: Minigame,
  { phase }: ContestView,
  play: Play,
  characters: readonly number[],
): { lesson: Lesson | undefined; staging: Staging } {
  const [lesson] = useState(() => {
    // Whoever reloads the page in the middle of a game wants to go on with it.
    const show =
      phase === "EXPLAINING" && createShow(minigame, play, characters);
    if (!show) return undefined;
    const shows = [show];
    return new Lesson({
      game: play,
      createShow: () =>
        shows.pop() ?? (createShow(minigame, play, characters) as DemoPlay),
    });
  });
  useEffect(
    () => lesson && play.subscribe(() => lesson.advance(performance.now())),
    [lesson, play],
  );
  useEffect(() => {
    if (phase !== "EXPLAINING") lesson?.end();
  }, [lesson, phase]);
  const staging = useSyncExternalStore(
    lesson?.subscribe ?? subscribeToNothing,
    () => lesson?.staging ?? plainStaging,
  );
  return { lesson, staging };
}

/**
 * On a phone, the cards of the players are at the top. So all of the picture has
 * to be below them, except for its lowest part, where they are on a computer.
 */
const roomForCards: ExtraRoom = { above: 0.15, below: -0.07 };

function findRoom(
  isGame: boolean,
  roomForCaption: number | undefined,
): { room?: ExtraRoom } {
  if (isGame) return isTouch() ? { room: roomForCards } : {};
  if (roomForCaption === undefined) return {};
  return { room: { above: 0, below: roomForCaption } };
}

/** Builds the scenes of the examples and of the game. */
export function useTheater(options: {
  play: Play;
  /** Ends the game on a stage of its own, which its scene already contains. */
  finale: FinaleShow;
  lesson: Lesson | undefined;
  characters: readonly number[];
  placeTag: PlaceTag;
  listener: MinigameListener;
  /** See `Minigame`. */
  roomForCaption: number | undefined;
  /** Something broke, so there will be no scene. */
  onTrouble: () => void;
}): {
  loadScene: () => Promise<CreateScene<Theater>>;
  /** Has to be called as soon as its first picture is there. */
  employ: (theater: Theater) => void;
} {
  const { play, finale, lesson, characters } = options;
  const { placeTag, listener, roomForCaption, onTrouble } = options;

  const planScene = useCallback(
    async (one: Play): Promise<MinigameSceneOptions> => {
      const isGame = one === play;
      const ear = isGame ? listener : listeners.get(one);
      if (ear) ear.hasScene = true;
      return {
        ...(await one.round.loadScenery()),
        characters: isGame
          ? characters
          : castDemo(characters, play.own, one.own),
        own: one.own,
        readMoment: () => one.moment,
        // No example goes on until somebody has won.
        ...(isGame && { readFinale: () => finale.moment }),
        ...findRoom(isGame, roomForCaption),
        placeTag,
        feedback: one.feedback,
        teams: one.round.teams,
        onStep: (position) => ear?.step(position),
      };
    },
    [play, finale, characters, placeTag, listener, roomForCaption],
  );

  const loadScene = useCallback(async () => {
    const findCurrent = () => lesson?.current ?? play;
    const first = findCurrent();
    const [{ Theater }, firstPlan, gamePlan] = await Promise.all([
      import("../../scene/minigame/theater.ts"),
      planScene(first),
      // Until everything is loaded, everybody may have become ready.
      planScene(play),
    ]);
    return (canvas: HTMLCanvasElement, context: WebGL2RenderingContext) => {
      const plan = findCurrent() === first ? firstPlan : gamePlan;
      return new Theater(canvas, context, findCurrent, plan);
    };
  }, [lesson, play, planScene]);

  const employ = useCallback(
    (theater: Theater) =>
      lesson?.employ({
        async build(one) {
          try {
            await theater.build(one, await planScene(one));
          } catch (error) {
            console.error(error);
            onTrouble();
          }
        },
        keepOnly: (one) => theater.keepOnly(one),
      }),
    [lesson, planScene, onTrouble],
  );
  return { loadScene, employ };
}

/** For whoever cannot see the scene. */
export function employNobody(lesson: Lesson | undefined): void {
  lesson?.employ(idleCrew);
}
