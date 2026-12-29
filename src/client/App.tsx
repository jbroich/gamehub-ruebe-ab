import { useEffect, useState, type ReactNode } from "react";
import type { BoardEvent } from "../shared/board.ts";
import type { ContestView } from "../shared/contest.ts";
import type { ClientMessage } from "../shared/messages.ts";
import { announce } from "./announcement.ts";
import { BoardScreen } from "./BoardScreen.tsx";
import { HostContext } from "./host/HostContext.ts";
import { HostOnBoard } from "./host/HostOnBoard.tsx";
import {
  findLastWords,
  findShowRemark,
  usePerformance,
  useRemark,
} from "./host/use-host.ts";
import type { Remark } from "./host/script.ts";
import type { Screen } from "./connection.ts";
import { ContestScreen } from "./ContestScreen.tsx";
import { Intro } from "./Intro.tsx";
import { EndShow } from "./ending/EndShow.tsx";
import { FinalPage } from "./ending/FinalPage.tsx";
import { prepareShow } from "./ending/ShowStage.tsx";
import { prepareShowSound } from "./ending/use-show-sound.ts";
import type { BoardShow } from "./scene/board/board-show.ts";
import type { DistrictScene } from "./scene/district-scene.ts";
import { DistrictStage } from "./scene/DistrictStage.tsx";
import { BackToLobby, Sheet } from "./Sheet.tsx";
import { SoundControl } from "./SoundControl.tsx";
import { findBriefingMs, useBoardShow, useCurtain } from "./useBoardShow.ts";
import { useBoardSound } from "./useBoardSound.ts";
import { useRunning } from "./useRunning.ts";
import { useMusic, useVolumes } from "./sound/use-sounds.ts";
import { WaitingRoom } from "./WaitingRoom.tsx";

type GameScreen = Extract<Screen, { name: "GAME" }>;

interface AppProps {
  screen: Screen;
  send: (message: ClientMessage) => void;
}

export function App(props: AppProps) {
  return (
    <>
      <CurrentScreen {...props} />
      <SoundControl />
    </>
  );
}

function CurrentScreen({ screen, send }: AppProps) {
  if (screen.name === "DENIED") {
    return (
      <Sheet title="Hier geht es nicht weiter">
        <p>Öffne das Spiel noch einmal aus der Lobby.</p>
        <BackToLobby />
      </Sheet>
    );
  }
  if (screen.name === "CONNECTING") {
    return (
      <Sheet title="Auf die Kresse!">
        <p role="status">
          {screen.trouble
            ? "Das Spiel ist gerade nicht erreichbar. Neuer Versuch …"
            : "Verbindung wird aufgebaut …"}
        </p>
      </Sheet>
    );
  }
  return <Game screen={screen} send={send} />;
}

/** The living district, and on top of it whatever the phase needs. */
function Game({
  screen,
  send,
}: {
  screen: GameScreen;
  send: (message: ClientMessage) => void;
}) {
  const { phase, players } = screen.view;
  const [scene, setScene] = useState<DistrictScene>();
  const [isSceneMissing, setIsSceneMissing] = useState(false);
  const board = "board" in phase ? phase.board : undefined;
  const show = useBoardShow(scene, board, players, screen.events);
  // A scene that broke down still exists, but it shows nothing any more.
  const visibleShow = isSceneMissing ? undefined : show;
  useBoardSound(visibleShow, isSceneMissing, board, players, screen.events);
  useMusic(phase.name);
  const contest = phase.name === "PLAYING" ? phase.contest : undefined;
  // Has to come after the show got the events, to know how long they take.
  // Effects of components further down would already run before that.
  const isContestOpen = useCurtain(
    show,
    contest,
    // Without a scene, nobody else says who is with whom.
    isSceneMissing ? findBriefingMs(screen.events) : 0,
  );
  const performance = usePerformance(board, players, screen.history);
  const { isHostQuiet } = useVolumes();
  const running = useRunning(visibleShow, board, screen.events);
  const tone = board && announce(board, players, running)?.tone;
  const isAsked = board?.decision !== undefined;
  const isSomebodyAsked = isAsked || board?.othersDecision !== undefined;
  const remark = useRemark({
    running,
    performance,
    // The awards are her show, where she has a place of her own.
    mayBegin:
      !isContestOpen &&
      board?.phase !== "AWARDS" &&
      !isSomebodyAsked &&
      (tone === undefined ||
        // Between two turns and while the dice fly, there is time for her.
        (tone === "CALM" && board?.phase === "ROLL") ||
        running.some(({ type }) => type === "ROUND_STARTED")),
    mustStop: isContestOpen || isAsked || tone === "LOUD",
  });
  const isLastRound = board !== undefined && board.round === board.rounds;
  useEffect(() => {
    if (!isLastRound) return;
    prepareShow();
    prepareShowSound();
  }, [isLastRound]);
  const host = board && !isHostQuiet && (
    <HostOnBoard remark={remark} scene={visibleShow && scene} place="BOARD" />
  );
  return (
    <HostContext value={isHostQuiet ? undefined : performance.script}>
      <DistrictStage
        onReady={setScene}
        onMissing={() => setIsSceneMissing(true)}
      />
      {!screen.connected && (
        <p role="alert" className="lost">
          Verbindung verloren. Neuer Versuch …
        </p>
      )}
      <Phase
        screen={screen}
        contest={isContestOpen ? contest : undefined}
        show={show}
        running={running}
        host={host}
        showRemark={findShowRemark(performance, screen.history)}
        lastWords={findLastWords(performance, screen.history)}
        isHostQuiet={isHostQuiet}
        send={send}
      />
    </HostContext>
  );
}

function Phase({
  screen,
  contest,
  show,
  running,
  host,
  showRemark,
  lastWords,
  isHostQuiet,
  send,
}: {
  screen: GameScreen;
  /** Missing as long as something is still to be seen on the board. */
  contest: ContestView | undefined;
  show: BoardShow | undefined;
  /** What everybody sees happen on the board. */
  running: readonly BoardEvent[];
  /** Kresse, if anybody wants to hear her. */
  host: ReactNode;
  /** What she says in the show after the last round. */
  showRemark: Remark | undefined;
  /** What she says next to the final page. */
  lastWords: Remark | undefined;
  isHostQuiet: boolean;
  send: (message: ClientMessage) => void;
}) {
  const { events, receivedAt } = screen;
  const { phase, players } = screen.view;
  switch (phase.name) {
    case "WAITING":
      return <WaitingRoom phase={phase} players={players} send={send} />;
    case "PLAYING": {
      const common = { board: phase.board, players, receivedAt };
      const { intro, board } = phase;
      if (intro) {
        return (
          <Intro
            intro={intro}
            you={board.you}
            players={players}
            receivedAt={receivedAt}
            show={show}
            send={send}
          />
        );
      }
      if (board.show) {
        return (
          <EndShow
            board={board}
            players={players}
            receivedAt={receivedAt}
            remark={showRemark}
            isHostQuiet={isHostQuiet}
            send={send}
          />
        );
      }
      return contest ? (
        <ContestScreen {...common} contest={contest} />
      ) : (
        <BoardScreen
          {...common}
          events={events}
          running={running}
          show={show}
          host={host}
          send={send}
        />
      );
    }
    case "FINISHED":
      // The same stage as before, with the same people on it.
      return (
        <EndShow
          board={phase.board}
          players={players}
          receivedAt={receivedAt}
          remark={lastWords}
          isHostQuiet={isHostQuiet}
          send={send}
        >
          <FinalPage
            ranking={phase.ranking}
            board={phase.board}
            history={screen.history}
          />
        </EndShow>
      );
    case "ABORTED":
      return (
        <Sheet title="Abgebrochen">
          <p>{phase.reason}.</p>
          <BackToLobby />
        </Sheet>
      );
  }
}
