import { useState } from "react";
import type { Minigame } from "../../server/minigames/minigame.ts";
import { gang } from "../../shared/gang.ts";
import type { PlayerView } from "../../shared/messages.ts";
import type { Contender } from "../minigames/contender.ts";
import { useKey } from "./parts.tsx";
import { PracticeGame } from "./PracticeGame.tsx";
import { PracticeMenu } from "./PracticeMenu.tsx";

const ownFigure = 0;

/**
 * For whoever waits until the host starts. The page closes it as soon as the
 * game begins, whatever is practiced at that moment.
 */
export function PracticeRoom({
  players,
  start,
  leave,
}: {
  players: readonly PlayerView[];
  /** Only for whoever may start the real game right now. */
  start: (() => void) | undefined;
  /** Back to the waiting room */
  leave: () => void;
}) {
  const [chosen, setChosen] = useState<{
    game: Minigame;
    contenders: readonly Contender[];
  }>();
  const back = () => (chosen ? setChosen(undefined) : leave());
  useKey("Escape", back);
  const status = <Status players={players} start={start} />;
  if (chosen) {
    return (
      <PracticeGame
        key={chosen.game.id}
        game={chosen.game}
        contenders={chosen.contenders}
        own={ownFigure}
        explains="FIRST"
      >
        {status}
        <button type="button" className="quiet" onClick={back}>
          <kbd>Esc</kbd> Andere Spiele
        </button>
      </PracticeGame>
    );
  }
  return (
    <main className="practice-menu">
      <header>
        <h1>Üben</h1>
        <p>Du gegen Bots, so oft du willst. Kohle gibt’s dafür keine.</p>
      </header>
      <div className="practice-status">
        {status}
        <button type="button" className="quiet" onClick={leave}>
          <kbd>Esc</kbd> Zurück
        </button>
      </div>
      <PracticeMenu
        choose={(game) =>
          setChosen({
            game,
            contenders: castPractice(
              players,
              game.kind === "DUEL" ? 2 : players.length,
            ),
          })
        }
      />
    </main>
  );
}

/** What happens outside, because nobody wants to miss the start. */
function Status({
  players,
  start,
}: {
  players: readonly PlayerView[];
  start: (() => void) | undefined;
}) {
  const people = players.filter(({ bot }) => !bot);
  const presentCount = people.filter(({ present }) => present).length;
  const host = people.find((player) => player.host);
  return (
    <>
      <p role="status">
        <b>
          {presentCount} von {people.length} da.
        </b>{" "}
        {start
          ? "Du kannst starten."
          : host?.you
            ? "Es fehlt noch jemand."
            : `Sobald ${host?.name} startet, bist du drin.`}
      </p>
      {start && (
        <button type="button" onClick={start}>
          Spiel starten
        </button>
      )}
    </>
  );
}

/** The player as they look already, and whoever is left of the gang. */
export function castPractice(
  players: readonly PlayerView[],
  figureCount: number,
): readonly Contender[] {
  const you = players.find((player) => player.you);
  const character = you?.character ?? 0;
  const others = [...gang.keys()].filter((other) => other !== character);
  return [
    { figure: ownFigure, name: you?.name ?? "Du", character },
    ...others.slice(0, figureCount - 1).map((other, index) => ({
      figure: index + 1,
      name: gang[other]?.name ?? "",
      character: other,
    })),
  ];
}
