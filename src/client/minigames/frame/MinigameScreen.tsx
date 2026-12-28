import { useCallback, useState } from "react";
import type { ContestView } from "../../../shared/contest.ts";
import type { Connection } from "../../connection.ts";
import { SceneStage } from "../../scene/SceneStage.tsx";
import type { MinigameScene } from "../../scene/minigame/minigame-scene.ts";
import type { CreateScene } from "../../scene/stage.ts";
import { choose } from "../../sound/effects/house.ts";
import { pageSound } from "../../sound/page-sound.ts";
import type { Contender } from "../contender.ts";
import type { Minigame } from "../minigame.ts";
import { Countdown, Exits, RoundNews } from "./Announcements.tsx";
import { FlatView } from "./FlatView.tsx";
import "./feedback.css";
import "./minigame.css";
import { NameTags, useNameTags } from "./NameTags.tsx";
import { Places } from "./places.ts";
import { Explanation, Ranking } from "./Panels.tsx";
import type { Play } from "./play.ts";
import { PlayerCards } from "./PlayerCards.tsx";
import { ReadyCheck } from "./ReadyCheck.tsx";
import { ScoreFlights } from "./ScoreFlights.tsx";
import { TeamScores } from "./TeamScores.tsx";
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
}

/** Any minigame from its explanation to its ranking. */
export function MinigameScreen({
  minigame,
  contest,
  receivedAt,
  contenders,
  you,
  connection,
}: MinigameScreenProps) {
  const play = usePlay(minigame, contest, you, connection);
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
  const listener = useMinigameSound(play, characters, picture === "SCENE");

  const loadScene = useCallback(async (): Promise<
    CreateScene<MinigameScene>
  > => {
    const [{ MinigameScene }, plan] = await Promise.all([
      import("../../scene/minigame/minigame-scene.ts"),
      play.round.loadScenery(),
    ]);
    return (canvas, context) =>
      new MinigameScene(canvas, context, {
        ...plan,
        characters,
        own: play.own,
        readMoment: () => play.moment,
        placeTag,
        feedback: play.feedback,
        teams: play.round.teams,
        onStep: (position) => listener.step(position),
      });
  }, [play, characters, placeTag, listener]);

  return (
    <main className="minigame" data-phase={phase}>
      {picture === "FLAT" ? (
        <FlatView play={play} contenders={contenders} places={places} />
      ) : (
        <>
          <SceneStage
            layer="MINIGAME"
            loadScene={loadScene}
            needsGraphicsCard
            onReady={({ camera }) => {
              places.find = (place) => camera.findPlace(place);
              setPicture("SCENE");
            }}
            onTrouble={() => setPicture("FLAT")}
          />
          <NameTags list={list} contenders={contenders} play={play} />
        </>
      )}
      <header className="minigame-title">
        <h1>{minigame.title}</h1>
        <p>{minigame.motto}</p>
      </header>
      {phase !== "EXPLAINING" && <Meter play={play} />}
      {phase !== "EXPLAINING" && <TeamScores play={play} />}
      {picture === "LOADING" && phase !== "EXPLAINING" && (
        <p className="loading-note">Bühne wird noch gefegt …</p>
      )}
      {phase === "EXPLAINING" && (
        <Explanation
          minigame={minigame}
          teams={play.round.teams}
          own={play.own}
        >
          <ReadyCheck
            contest={contest}
            receivedAt={receivedAt}
            contenders={contenders}
            you={you}
            confirm={confirm}
          />
        </Explanation>
      )}
      {phase === "RANKING" && (
        <Ranking
          ranking={contest.ranking ?? []}
          contenders={contenders}
          teams={play.round.teams}
          verdicts={minigame.verdicts}
        />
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
      {Overlay && <Overlay play={play} contenders={contenders} />}
      <PlayerCards
        play={play}
        contenders={contenders}
        unready={phase === "EXPLAINING" ? contest.unready : undefined}
      />
      <ScoreFlights play={play} places={places} contenders={contenders} />
    </main>
  );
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
