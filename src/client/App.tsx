import type { ClientMessage } from "../shared/messages.ts";
import { BoardScreen } from "./BoardScreen.tsx";
import type { Screen } from "./connection.ts";
import { ContestScreen } from "./ContestScreen.tsx";
import { FinalRanking } from "./FinalRanking.tsx";
import { DistrictStage } from "./scene/DistrictStage.tsx";
import { BackToLobby, Sheet } from "./Sheet.tsx";
import { WaitingRoom } from "./WaitingRoom.tsx";

export function App({
  screen,
  send,
}: {
  screen: Screen;
  send: (message: ClientMessage) => void;
}) {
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
      <Sheet title="Halt die Kresse!">
        <p role="status">
          {screen.trouble
            ? "Das Spiel ist gerade nicht erreichbar. Neuer Versuch …"
            : "Verbindung wird aufgebaut …"}
        </p>
      </Sheet>
    );
  }
  return (
    <>
      <DistrictStage />
      {!screen.connected && (
        <p role="alert" className="lost">
          Verbindung verloren. Neuer Versuch …
        </p>
      )}
      <Phase screen={screen} send={send} />
    </>
  );
}

function Phase({
  screen,
  send,
}: {
  screen: Extract<Screen, { name: "GAME" }>;
  send: (message: ClientMessage) => void;
}) {
  const { events, receivedAt } = screen;
  const { phase, players } = screen.view;
  switch (phase.name) {
    case "WAITING":
      return <WaitingRoom phase={phase} players={players} send={send} />;
    case "PLAYING": {
      const { board, contest } = phase;
      const common = { board, players, receivedAt };
      return contest ? (
        <ContestScreen {...common} contest={contest} />
      ) : (
        <BoardScreen {...common} events={events} send={send} />
      );
    }
    case "FINISHED":
      return <FinalRanking ranking={phase.ranking} />;
    case "ABORTED":
      return (
        <Sheet title="Abgebrochen">
          <p>{phase.reason}.</p>
          <BackToLobby />
        </Sheet>
      );
  }
}
