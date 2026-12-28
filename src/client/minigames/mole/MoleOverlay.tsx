import type { ComponentType } from "react";
import { countNeededFingers } from "../../../shared/minigames/mole.ts";
import type { Play } from "../frame/play.ts";
import { useMoment } from "../frame/use-play.ts";
import type { OverlayProps } from "../minigame.ts";
import "./mole.css";
import type { MoleWatch } from "./mole-watch.ts";
import { describeCrack, writeNote } from "./words.ts";

interface Props {
  readonly play: Play;
  readonly watch: MoleWatch;
  readonly names: readonly string[];
}

/**
 * What only this player knows. It is as quiet as possible and looks the same for
 * everybody, because the others may sit next to them.
 */
export function createMoleOverlay(
  watch: MoleWatch,
): ComponentType<OverlayProps> {
  return function MoleOverlay({ play, contenders }) {
    const isVisible = useMoment(
      play,
      ({ phase }) => phase === "COUNTDOWN" || phase === "PLAYING",
    );
    const stage = useMoment(play, (moment) => watch.findStage(moment));
    if (!isVisible || stage === "OVER") return null;
    const names = contenders.map(({ name }) => name);
    const isPlaying = play.own >= 0;
    return (
      <section className="mole">
        {isPlaying && <Note play={play} watch={watch} names={names} />}
        {isPlaying && stage === "CARRYING" && (
          <Crack play={play} watch={watch} />
        )}
        {stage === "ACCUSING" && (
          <Accusation play={play} watch={watch} names={names} />
        )}
      </section>
    );
  };
}

function Note({ play, watch, names }: Props) {
  const isOpen = useMoment(play, (moment) => watch.isNoteOpen(moment));
  const { privateDetails } = watch;
  return (
    <p className="note">
      {isOpen && privateDetails ? (
        writeNote(privateDetails, names)
      ) : (
        <>
          <kbd>W</kbd> Dein Zettel
        </>
      )}
    </p>
  );
}

/** Whether it is up to this player to tell the others, or to trust them. */
function Crack({ play, watch }: Omit<Props, "names">) {
  const side = useMoment(play, (moment) => watch.findCrack(moment)?.side ?? 2);
  const isPractice = useMoment(play, (moment) => watch.isPractice(moment));
  // Every gate begins with a new element, even if it is on the same side.
  const gate = useMoment(play, (moment) => watch.findGates(moment).length);
  if (side === 2) return null;
  if (side === 0) {
    return (
      <p className="crack" key={gate} aria-live="polite">
        Du siehst nichts. Wem traust du?
      </p>
    );
  }
  const text = describeCrack(side < 0 ? -1 : 1);
  return (
    <p className="crack seen" key={gate} aria-live="polite">
      <b>{isPractice ? "Alle sehen" : "Nur du siehst"}</b>
      <i className={side < 0 ? "rotten" : ""} />
      <i className={side > 0 ? "rotten" : ""} />
      <span>{text}</span>
    </p>
  );
}

function Accusation({ play, watch, names }: Props) {
  const timeLeft = useMoment(
    play,
    (moment) => Math.round(watch.findTimeLeft(moment) * 80) / 80,
  );
  // A text, because React compares those by their content.
  const accused = useMoment(play, (moment) =>
    names.map((_, position) => watch.findAccused(position, moment)).join(),
  )
    .split(",")
    .map(Number);
  const needed = countNeededFingers(names.length);
  return (
    <div className="accusation">
      <h2>
        Wer war’s?
        {play.own >= 0 && (
          <>
            {" "}
            <kbd>←</kbd> <kbd>→</kbd>
          </>
        )}
      </h2>
      <ul>
        {names.map((name, position) => (
          <li key={position} className={position === play.own ? "own" : ""}>
            {name} <b>→ {names[accused[position] ?? -1] ?? "?"}</b>
          </li>
        ))}
      </ul>
      <p>{needed} Ehrliche müssen richtig liegen</p>
      <span className="time" style={{ width: `${timeLeft * 100}%` }} />
    </div>
  );
}
