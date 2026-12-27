import { useEffect, useState } from "react";
import type {
  ClientMessage,
  PhaseView,
  PlayerView,
  RankedPlayer,
} from "../shared/messages.ts";
import { lobbyUrl, type Screen } from "./connection.ts";
import { Playground } from "./Playground.tsx";
import { DistrictStage } from "./scene/DistrictStage.tsx";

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
  const { view, receivedAt, connected } = screen;
  return (
    <>
      <DistrictStage />
      {!connected && (
        <p role="alert" className="lost">
          Verbindung verloren. Neuer Versuch …
        </p>
      )}
      <Phase
        phase={view.phase}
        players={view.players}
        receivedAt={receivedAt}
        start={() => send({ type: "START" })}
      />
    </>
  );
}

function Phase({
  phase,
  players,
  receivedAt,
  start,
}: {
  phase: PhaseView;
  players: PlayerView[];
  receivedAt: number;
  start: () => void;
}) {
  switch (phase.name) {
    case "WAITING":
      return (
        <Sheet title="Halt die Kresse!">
          <Gang players={players} />
          <WaitingNote phase={phase} players={players} start={start} />
        </Sheet>
      );
    case "PLAYING":
      return (
        <Sheet title="Die Bande wärmt sich auf">
          <Playground players={players} />
          <Countdown remainingMs={phase.remainingMs} receivedAt={receivedAt} />
        </Sheet>
      );
    case "FINISHED":
      return (
        <Sheet title="Feierabend!">
          <Ranking ranking={phase.ranking} />
          <BackToLobby />
        </Sheet>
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

function WaitingNote({
  phase,
  players,
  start,
}: {
  phase: Extract<PhaseView, { name: "WAITING" }>;
  players: PlayerView[];
  start: () => void;
}) {
  if (!phase.inCharge) {
    const host = players.find((player) => player.host);
    return <p role="status">{host?.name} startet gleich das Spiel.</p>;
  }
  return (
    <>
      <button type="button" disabled={!phase.canStart} onClick={start}>
        Spiel starten
      </button>
      {!phase.canStart && <p role="status">Es muss noch jemand dazukommen.</p>}
    </>
  );
}

function Gang({ players }: { players: PlayerView[] }) {
  return (
    <ul className="gang">
      {players.map((player, position) => (
        <li key={position} className={player.present ? "here" : ""}>
          <b>{player.name}</b>
          {player.you && " (du)"}
          <span>
            {player.present ? "Ist da" : player.joined ? "Ist weg" : "Fehlt"}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Ranking({ ranking }: { ranking: RankedPlayer[] }) {
  return (
    <ol className="gang">
      {ranking.map((player, position) => (
        <li key={position} className={player.finished ? "here" : ""}>
          <b>
            {player.placement}. {player.name}
          </b>
          {player.you && " (du)"}
          {!player.finished && <span>Nicht bis zum Schluss dabei</span>}
        </li>
      ))}
    </ol>
  );
}

function Countdown({
  remainingMs,
  receivedAt,
}: {
  remainingMs: number;
  receivedAt: number;
}) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(performance.now()), 100);
    return () => clearInterval(timer);
  }, []);
  const left = Math.max(0, remainingMs - (now - receivedAt));
  return <p className="countdown">{Math.ceil(left / 1000)}</p>;
}

function BackToLobby() {
  return (
    <a className="button" href={lobbyUrl()}>
      Zurück zur Lobby
    </a>
  );
}

function Sheet({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <main>
      <h1>{title}</h1>
      {children}
    </main>
  );
}
