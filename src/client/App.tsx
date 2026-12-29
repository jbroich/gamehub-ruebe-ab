import { useRef, useState, type ReactNode } from "react";
import type { BoardView } from "../shared/board.ts";
import type { ContestView } from "../shared/contest.ts";
import type { ClientMessage, RankedPlayer } from "../shared/messages.ts";
import { BoardScreen } from "./BoardScreen.tsx";
import { HostContext } from "./host/HostContext.ts";
import { HostOnBoard } from "./host/HostOnBoard.tsx";
import { findLastWords, usePerformance, useRemark } from "./host/use-host.ts";
import type { Screen } from "./connection.ts";
import { ContestScreen } from "./ContestScreen.tsx";
import { FinalRanking } from "./FinalRanking.tsx";
import type { BoardShow } from "./scene/board/board-show.ts";
import type { DistrictScene } from "./scene/district-scene.ts";
import { DistrictStage } from "./scene/DistrictStage.tsx";
import { BackToLobby, Sheet } from "./Sheet.tsx";
import { SoundControl } from "./SoundControl.tsx";
import {
  findBriefingMs,
  useBoardShow,
  useCover,
  useCurtain,
} from "./useBoardShow.ts";
import { useBoardSound } from "./useBoardSound.ts";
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
  const remark = useRemark({
    show: visibleShow,
    board,
    events: screen.events,
    performance,
    isBusy: isContestOpen,
  });
  // The end of the evening takes no time on the board, so it is never running.
  const isOver = phase.name === "FINISHED";
  const host = board && !isHostQuiet && (
    <HostOnBoard
      remark={isOver ? findLastWords(performance, screen.history) : remark}
      scene={visibleShow && scene}
      place={isOver ? "ENDING" : "BOARD"}
    />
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
        host={host}
        send={send}
      />
    </HostContext>
  );
}

function Phase({
  screen,
  contest,
  show,
  host,
  send,
}: {
  screen: GameScreen;
  /** Missing as long as something is still to be seen on the board. */
  contest: ContestView | undefined;
  show: BoardShow | undefined;
  /** Kresse, if anybody wants to hear her. */
  host: ReactNode;
  send: (message: ClientMessage) => void;
}) {
  const { events, receivedAt } = screen;
  const { phase, players } = screen.view;
  switch (phase.name) {
    case "WAITING":
      return <WaitingRoom phase={phase} players={players} send={send} />;
    case "PLAYING": {
      const common = { board: phase.board, players, receivedAt };
      return contest ? (
        <ContestScreen {...common} contest={contest} />
      ) : (
        <BoardScreen
          {...common}
          events={events}
          show={show}
          host={host}
          send={send}
        />
      );
    }
    case "FINISHED":
      return (
        <>
          <Ending ranking={phase.ranking} board={phase.board} show={show} />
          {host}
        </>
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

/** Leaves room for the gang that cheers and sulks next to it. */
function Ending({
  ranking,
  board,
  show,
}: {
  ranking: RankedPlayer[];
  board: BoardView;
  show: BoardShow | undefined;
}) {
  const sheet = useRef<HTMLDivElement>(null);
  useCover(show, sheet);
  return (
    <div ref={sheet} className={show ? "ending" : ""}>
      <FinalRanking ranking={ranking} board={board} />
    </div>
  );
}
