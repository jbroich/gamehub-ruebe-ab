import { useCallback, useEffect, useState } from "react";
import { rules as boardRules } from "../../../shared/board.ts";
import type { ContestView } from "../../../shared/contest.ts";
import type { Connection } from "../../connection.ts";
import { SceneStage } from "../../scene/SceneStage.tsx";
import { TouchControls } from "../../touch/TouchControls.tsx";
import { useTouch } from "../../touch/use-touch.ts";
import { choose } from "../../sound/effects/house.ts";
import { pageSound } from "../../sound/page-sound.ts";
import type { Contender } from "../contender.ts";
import { Finale } from "../finale/Finale.tsx";
import { FinaleShow } from "../finale/finale-show.ts";
import type { Minigame } from "../minigame.ts";
import { Countdown, Exits, RoundNews } from "./Announcements.tsx";
import { BreakSign } from "./BreakSign.tsx";
import { castDemo } from "./cast.ts";
import { FlatView } from "./FlatView.tsx";
import "./feedback.css";
import { findKeyHelp, Keyboard } from "./Keyboard.tsx";
import { LessonPanel, Readers } from "./LessonPanel.tsx";
import "./lesson.css";
import "./minigame.css";
import { NameTags, useNameTags } from "./NameTags.tsx";
import { Places } from "./places.ts";
import { Explanation } from "./Panels.tsx";
import type { Play } from "./play.ts";
import { PlayerCards } from "./PlayerCards.tsx";
import { PracticeEnd } from "./PracticeEnd.tsx";
import { ReadyCheck, type PracticeOffer } from "./ReadyCheck.tsx";
import { ScoreFlights } from "./ScoreFlights.tsx";
import { TeamScores } from "./TeamScores.tsx";
import { ShutterDoor } from "./ShutterDoor.tsx";
import { Broadcast, Television } from "./Television.tsx";
import { employNobody, useLesson, useTheater } from "./use-lesson.ts";
import { useGlance, usePlay } from "./use-play.ts";
import { useMinigameSound } from "./use-minigame-sound.ts";

export interface MinigameScreenProps {
  readonly minigame: Minigame;
  readonly contest: ContestView;
  /** When the view arrived, to count down from there. */
  readonly receivedAt: number;
  /** Two to six, in the order of `contest.figures`. */
  readonly contenders: readonly Contender[];
  /** The figure of this player. If it does not take part, the player watches. */
  readonly you: number;
  readonly connection: Pick<Connection, "send" | "onSnapshot">;
  /** Missing if there is nothing to try out before, or already the practice. */
  readonly offer?: PracticeOffer | undefined;
  /** Whether it does not count, so that nobody gets a stage or cash. */
  readonly isPractice?: boolean;
}

interface Cast {
  readonly contenders: readonly Contender[];
}

/** Any minigame from its explanation to its ranking. */
export function MinigameScreen({
  minigame,
  contest,
  receivedAt,
  contenders,
  you,
  connection,
  offer,
  isPractice = false,
}: MinigameScreenProps) {
  const { play, keys } = usePlay(minigame, contest, you, connection);
  const [picture, setPicture] = useState<"LOADING" | "SCENE" | "FLAT">(
    "LOADING",
  );
  const [places] = useState(() => new Places());
  const { list, placeTag } = useNameTags(places);
  const { phase } = contest;
  const { Overlay } = play.round;
  // Nobody changes their looks in the middle of a game.
  const [characters] = useState(() =>
    contenders.map(({ character }) => character),
  );

  const confirm = useCallback(() => {
    pageSound.mixer.play(choose);
    connection.send({ type: "READY" });
  }, [connection]);
  const [finale] = useState(() => new FinaleShow());
  useEffect(() => {
    if (!isPractice) finale.follow(contest, receivedAt);
  }, [finale, contest, receivedAt, isPractice]);
  const listener = useMinigameSound(
    play,
    contest.game,
    finale,
    characters,
    picture === "SCENE",
  );
  const { lesson, staging } = useLesson(minigame, contest, play, characters);
  const { show, card, shutter } = staging;
  const useFlatPicture = useCallback(() => setPicture("FLAT"), []);
  const { loadScene, employ } = useTheater({
    play,
    finale,
    lesson,
    characters,
    placeTag,
    listener,
    roomForCaption: minigame.roomForCaption,
    onTrouble: useFlatPicture,
  });
  const isTouch = useTouch();
  const hasScene = picture !== "FLAT";
  useEffect(() => {
    if (!hasScene) employNobody(lesson);
  }, [hasScene, lesson]);

  /** What is in the picture right now, and who plays in it. */
  const shown = show ?? play;
  const cast = show ? castDemo(contenders, play.own, show.own) : contenders;
  const isWatching = play.own < 0;
  const readyCheck = phase === "EXPLAINING" && (
    <ReadyCheck
      contest={contest}
      receivedAt={receivedAt}
      contenders={contenders}
      you={you}
      confirm={confirm}
      offer={offer}
    />
  );

  return (
    <main
      className="minigame"
      data-phase={phase}
      data-act={show ? "LESSON" : "GAME"}
    >
      <div className="picture">
        {hasScene ? (
          <>
            <SceneStage
              layer="MINIGAME"
              loadScene={loadScene}
              needsGraphicsCard
              onReady={(theater) => {
                places.find = (place) => theater.camera.findPlace(place);
                setPicture("SCENE");
                employ(theater);
              }}
              onTrouble={useFlatPicture}
            />
            <NameTags
              list={list}
              contenders={cast}
              play={shown}
              // Whoever watches does not see themselves.
              ownLabel={show && isWatching ? cast[show.own]?.name : "Du"}
            />
          </>
        ) : (
          <FlatView play={shown} contenders={cast} places={places} />
        )}
        {show && (
          <>
            <Meter play={show} />
            <TeamScores play={show} />
            <Example show={show} contenders={cast} />
            <ScoreFlights play={show} places={places} contenders={cast} />
            <Broadcast show={show} card={card} />
          </>
        )}
      </div>
      {show ? (
        <>
          <Television />
          <Keyboard
            helps={findKeyHelp(minigame.keys, show.round.teams, show.own)}
            show={show}
          />
          <LessonPanel
            game={contest.game}
            minigame={minigame}
            teams={play.round.teams}
            own={play.own}
          >
            <Readers
              contenders={contenders}
              unready={contest.unready}
              practicing={contest.practicing}
            />
            {readyCheck}
          </LessonPanel>
        </>
      ) : (
        <header className="minigame-title">
          <h1>{minigame.title}</h1>
          <p>{minigame.motto}</p>
        </header>
      )}
      {!show && phase !== "EXPLAINING" && (
        <>
          <Meter play={play} />
          <TeamScores play={play} />
        </>
      )}
      {picture === "LOADING" && phase !== "EXPLAINING" && (
        <p className="loading-note">Bühne wird noch gefegt …</p>
      )}
      {!show && phase === "EXPLAINING" && (
        <Explanation
          minigame={minigame}
          teams={play.round.teams}
          own={play.own}
        >
          {readyCheck}
        </Explanation>
      )}
      <Countdown play={play} />
      <Exits
        play={play}
        contenders={contenders}
        describe={(names) => minigame.describeExit(names)}
      />
      <RoundNews play={play} contenders={contenders} />
      <p className="for-ears" role="status">
        {announcePhase(contest, contenders)}
      </p>
      {!show && Overlay && <Overlay play={play} contenders={contenders} />}
      {!show && (
        <PlayerCards
          play={play}
          contenders={contenders}
          unready={phase === "EXPLAINING" ? contest.unready : undefined}
          practicing={contest.practicing}
        />
      )}
      {!show && play.round.readBreak && (
        <BreakSign
          play={play}
          contenders={contenders}
          goal={minigame.goal ?? minigame.motto}
          stake={isPractice ? undefined : boardRules.duelStake}
        />
      )}
      {!show && (
        <ScoreFlights play={play} places={places} contenders={contenders} />
      )}
      {isTouch &&
        !isWatching &&
        (phase === "COUNTDOWN" || phase === "PLAYING") && (
          <TouchControls
            helps={findKeyHelp(minigame.keys, play.round.teams, play.own)}
            keys={keys}
          />
        )}
      {phase === "RANKING" && isPractice && (
        <PracticeEnd ranking={contest.ranking} you={you} />
      )}
      {phase === "RANKING" && !isPractice && (
        <Finale
          play={play}
          show={finale}
          minigame={minigame}
          contest={contest}
          contenders={contenders}
          places={places}
          you={you}
          isFlat={picture !== "SCENE"}
          confirm={confirm}
        />
      )}
      <ShutterDoor shutter={shutter} title={minigame.title} />
    </main>
  );
}

/** What the game itself lays above its picture, for a round of its own. */
function Example({ show, contenders }: { show: Play } & Cast) {
  const { Overlay } = show.round;
  return Overlay ? <Overlay play={show} contenders={contenders} /> : null;
}

/** For whoever listens to the page. Everybody else sees it. */
function announcePhase(
  { phase, ranking = [] }: ContestView,
  contenders: readonly Contender[],
): string {
  switch (phase) {
    case "EXPLAINING":
      return "";
    case "COUNTDOWN":
      return "Gleich geht es los.";
    case "PLAYING":
      return "Los!";
    case "RANKING": {
      const winners = contenders.filter(({ figure }) =>
        ranking[0]?.includes(figure),
      );
      const list = new Intl.ListFormat("de");
      return `Vorbei. Gewonnen: ${list.format(winners.map(({ name }) => name))}.`;
    }
  }
}

function Meter({ play }: { play: Play }) {
  const value = useGlance(play, (moment) => play.round.readMeter(moment).value);
  const caption = useGlance(
    play,
    (moment) => play.round.readMeter(moment).caption,
  );
  return (
    <p className="meter">
      <b>{value}</b>
      <span>{caption}</span>
    </p>
  );
}
