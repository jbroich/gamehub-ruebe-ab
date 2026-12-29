import { useCallback, useState } from "react";
import { rules } from "../shared/board.ts";
import { gang } from "../shared/gang.ts";
import type {
  ClientMessage,
  PhaseView,
  PlayerView,
  RoundCount,
} from "../shared/messages.ts";
import { characterNameOf, figureStyleOf } from "./characters.ts";
import { useKit } from "./practice/load-kit.ts";
import { Sheet } from "./Sheet.tsx";
import { steps } from "./sound/effects/steps.ts";
import { pageSound } from "./sound/page-sound.ts";

const roundNames: Record<RoundCount, string> = {
  5: "kurz",
  8: "normal",
  12: "lang",
};

export function WaitingRoom({
  phase,
  players,
  send,
}: {
  phase: Extract<PhaseView, { name: "WAITING" }>;
  players: PlayerView[];
  send: (message: ClientMessage) => void;
}) {
  const [isPracticing, setIsPracticing] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const giveUp = useCallback(() => {
    setIsPracticing(false);
    setHasFailed(true);
  }, []);
  const kit = useKit(isPracticing, giveUp);
  const start = () => send({ type: "START" });
  if (kit) {
    return (
      <kit.PracticeRoom
        players={players}
        start={phase.canStart ? start : undefined}
        leave={() => setIsPracticing(false)}
      />
    );
  }
  return (
    <Sheet title="Auf die Kresse!">
      <Gang players={players} />
      <CharacterChoice
        players={players}
        pick={(character) => {
          introduce(character);
          send({ type: "PICK_CHARACTER", character });
        }}
      />
      {phase.inCharge ? (
        <div className="charge">
          <RoundChoice
            rounds={phase.rounds}
            choose={(rounds) => send({ type: "SET_ROUNDS", rounds })}
          />
          <div>
            {!phase.canStart && (
              <p role="status">Es muss noch jemand dazukommen.</p>
            )}
            <button type="button" disabled={!phase.canStart} onClick={start}>
              Spiel starten
            </button>
          </div>
        </div>
      ) : (
        <p role="status">
          {players.find((player) => player.host)?.name} startet gleich das
          Spiel: {phase.rounds} Runden.
        </p>
      )}
      <div className="practice-offer">
        <button
          type="button"
          disabled={isPracticing}
          onClick={() => {
            setHasFailed(false);
            setIsPracticing(true);
          }}
        >
          Minispiele üben
        </button>
        <p role={hasFailed ? "alert" : undefined}>
          {hasFailed
            ? "Üben klappt gerade nicht. Versuch es noch mal."
            : "Gegen Bots, bis es losgeht."}
        </p>
      </div>
    </Sheet>
  );
}

/** Whoever is picked walks up with the steps that belong to them. */
function introduce(character: number): void {
  const step = steps[characterNameOf(character)];
  for (const [index, volume] of [0.9, 1.4, 2].entries()) {
    pageSound.mixer.play(step, { volume, delay: 0.05 + index * 0.3 });
  }
}

function Gang({ players }: { players: PlayerView[] }) {
  return (
    <ul className="gang pairs">
      {players.map((player, position) => (
        <li key={position} className={player.present ? "here" : ""}>
          <b>{player.name}</b>
          {player.you && " (du)"}
          <span>{describePresence(player)}</span>
        </li>
      ))}
    </ul>
  );
}

function describePresence({ bot, joined, present }: PlayerView): string {
  if (bot) return "Füllt die Bande auf";
  if (present) return "Ist da";
  return joined ? "Ist weg" : "Fehlt";
}

function CharacterChoice({
  players,
  pick,
}: {
  players: PlayerView[];
  pick: (character: number) => void;
}) {
  return (
    <fieldset data-sound="own">
      <legend>Welche Visage?</legend>
      <div className="choices">
        {gang.map(({ id, name, vegetable }, character) => {
          const owner = players.find(
            (player) => player.character === character,
          );
          const isTaken = owner !== undefined && !owner.you;
          return (
            <label key={id} className="choice" style={figureStyleOf(character)}>
              <input
                type="radio"
                name="character"
                checked={owner?.you ?? false}
                disabled={isTaken}
                onChange={() => pick(character)}
              />
              <b>{name}</b>
              <span>{isTaken ? `Gehört ${owner.name}` : vegetable}</span>
            </label>
          );
        })}
      </div>
      <p>Wer nicht wählt, nimmt, was übrig bleibt.</p>
    </fieldset>
  );
}

function RoundChoice({
  rounds,
  choose,
}: {
  rounds: RoundCount;
  choose: (rounds: RoundCount) => void;
}) {
  return (
    <fieldset>
      <legend>Wie viele Runden?</legend>
      <div className="choices three">
        {rules.roundChoices.map((count) => (
          <label key={count} className="choice">
            <input
              type="radio"
              name="rounds"
              checked={count === rounds}
              onChange={() => choose(count)}
            />
            <b>{count}</b>
            <span>{roundNames[count]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
