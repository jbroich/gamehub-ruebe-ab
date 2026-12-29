import { useEffect, useRef, useState, type ReactNode } from "react";
import type { BoardEvent, BoardView, Choice } from "../shared/board.ts";
import type { ClientMessage, PlayerView } from "../shared/messages.ts";
import { announce } from "./announcement.ts";
import { AnnouncementLine } from "./AnnouncementLine.tsx";
import { BoardSigns } from "./BoardSigns.tsx";
import { DecisionPanel } from "./DecisionPanel.tsx";
import { LastRoundSign } from "./ending/LastRoundSign.tsx";
import { News } from "./News.tsx";
import { areaOf } from "./news.ts";
import { OfferPanel } from "./OfferPanel.tsx";
import { OfferMemory } from "./offers.ts";
import type { BoardShow } from "./scene/board/board-show.ts";
import { choose as chooseSound, unfold } from "./sound/effects/house.ts";
import { pageSound } from "./sound/page-sound.ts";
import { StewHeadline } from "./StewHeadline.tsx";
import { Standings } from "./Standings.tsx";
import { useCover } from "./useBoardShow.ts";

/** In angles, for every press of an arrow key */
const turnPerPress = 0.15;
const turns: Record<string, readonly [sideways: number, upwards: number]> = {
  ArrowLeft: [-turnPerPress, 0],
  ArrowRight: [turnPerPress, 0],
  ArrowUp: [0, -turnPerPress / 2],
  ArrowDown: [0, turnPerPress / 2],
};

/** Everything that lies on top of the board. Leaves the middle to the scene. */
export function BoardScreen({
  board,
  players,
  events,
  running,
  receivedAt,
  show,
  host,
  send,
}: {
  board: BoardView;
  players: PlayerView[];
  events: readonly BoardEvent[];
  /** What everybody sees happen right now. */
  running: readonly BoardEvent[];
  receivedAt: number;
  /** Missing until the scene runs, or if it never does. */
  show: BoardShow | undefined;
  /** Kresse, whenever she has something to say. */
  host: ReactNode;
  send: (message: ClientMessage) => void;
}) {
  const { decision, round, you, turn, figures } = board;
  // Everybody looks at whoever has the turn.
  const pad = figures[turn?.figure ?? you]?.pad ?? 0;
  const question = decision && `${round} ${decision.kind} ${pad}`;
  const choose = (choice: Choice) => {
    if (!decision) return;
    pageSound.mixer.play(chooseSound);
    send({ type: "DECIDE", kind: decision.kind, choice });
  };
  const announcement = announce(board, players, running);
  const [memory] = useState(() => new OfferMemory());
  const offer = memory.follow(board, players, running);
  // The only event that needs more room than a line: who is with whom.
  const teamsDrawn = running.findLast(({ type }) => type === "TEAMS_DRAWN");
  const isLastRoundStarting = running.some(
    (event) => event.type === "ROUND_STARTED" && event.isLast,
  );
  const hud = useRef<HTMLElement>(null);
  useCover(show, hud, question ?? (offer && `${offer.figure} ${offer.kind}`));
  // The panel and the pads show the same options, so they light up together.
  const [aim, setAim] = useState<{ question?: string; option?: number }>({});
  const aimed = aim.question === question ? aim.option : undefined;
  const aimAt = (option: number | undefined) =>
    setAim({
      ...(question && { question }),
      ...(option !== undefined && { option }),
    });
  return (
    <>
      {show && (
        <BoardSigns
          board={board}
          players={players}
          show={show}
          aimed={aimed}
          aimAt={aimAt}
          choose={choose}
        />
      )}
      {isLastRoundStarting && <LastRoundSign board={board} players={players} />}
      {teamsDrawn?.type === "TEAMS_DRAWN" && (
        <StewHeadline event={teamsDrawn} players={players} />
      )}
      <main ref={hud} className={turn?.figure === you ? "hud own-turn" : "hud"}>
        <header className="round">
          <h1>
            Runde {round} von {board.rounds}
          </h1>
          <p>{areaOf(pad)}</p>
        </header>
        <div className="news">
          {announcement && (
            <AnnouncementLine announcement={announcement} players={players} />
          )}
          <News events={events} players={players} />
          {host}
        </div>
        {show && <MapSwitch show={show} question={question} />}
        <Standings board={board} players={players} />
        {decision ? (
          <DecisionPanel
            key={question}
            decision={decision}
            board={board}
            players={players}
            receivedAt={receivedAt}
            show={show}
            aimed={aimed}
            aimAt={aimAt}
            choose={choose}
          />
        ) : (
          offer && <OfferPanel offer={offer} players={players} />
        )}
      </main>
    </>
  );
}

/** Opens and closes the overview, and lets the arrow keys look around. */
function MapSwitch({
  show,
  question,
}: {
  show: BoardShow;
  /** What the player has to decide. A new question closes the map. */
  question: string | undefined;
}) {
  const [isOpen, setIsOpen] = useState(false);
  useEffect(() => {
    if (question) setIsOpen(false);
  }, [question]);
  useEffect(() => {
    show.openMap(isOpen);
    return () => show.openMap(false);
  }, [show, isOpen]);
  const toggle = () => {
    setIsOpen((before) => !before);
    pageSound.mixer.play(unfold);
  };
  useEffect(() => {
    const listen = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key.toLowerCase() === "k" && !event.repeat) toggle();
      const turn = turns[event.key];
      if (!turn) return;
      // They would scroll the page on small screens.
      event.preventDefault();
      show.turnBy(...turn);
    };
    addEventListener("keydown", listen);
    return () => removeEventListener("keydown", listen);
  }, [show]);
  return (
    <button
      type="button"
      className="map"
      aria-pressed={isOpen}
      aria-keyshortcuts="K"
      data-sound="own"
      onClick={toggle}
    >
      <kbd>K</kbd>
      Karte
    </button>
  );
}
