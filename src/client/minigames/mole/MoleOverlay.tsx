import type { ComponentType } from "react";
import {
  countNeededFingers,
  type Side,
} from "../../../shared/minigames/mole.ts";
import { countSmallerTeam } from "../../../shared/minigames/teams.ts";
import { figureStyleOf } from "../../characters.ts";
import type { Contender } from "../contender.ts";
import type { Play } from "../frame/play.ts";
import { Portrait } from "../frame/Portrait.tsx";
import { useMoment } from "../frame/use-play.ts";
import type { CardNoteProps, OverlayProps } from "../minigame.ts";
import "./mole.css";
import type { Mark, MoleWatch } from "./mole-watch.ts";
import { advise, arrows, describeMarks, describeRole } from "./words.ts";

interface Props {
  readonly play: Play;
  readonly watch: MoleWatch;
}

/**
 * One line that says what this player should do now, and at the end a choice
 * between faces. Everything looks the same for everybody and only the words are
 * different, because the others may sit next to them.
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
    const isRoleShown = useMoment(play, (moment) => watch.isRoleShown(moment));
    if (!isVisible || stage === "OVER" || stage === "SUSPENSE") return null;
    const names = contenders.map(({ name }) => name);
    const isPlaying = play.own >= 0;
    if (stage === "ACCUSING") {
      return <Accusation play={play} watch={watch} contenders={contenders} />;
    }
    if (isRoleShown) return <RoleCard watch={watch} names={names} />;
    return (
      <section className="mole">
        {stage !== "WAITING" && (
          <Advice play={play} watch={watch} names={names} />
        )}
        {isPlaying && (
          <p className="reminder">
            <kbd>W</kbd> halten: Wer bin ich?
          </p>
        )}
      </section>
    );
  };
}

/** Large enough that nobody starts without knowing. */
function RoleCard({
  watch: { privateDetails },
  names,
}: Omit<Props, "play"> & { names: readonly string[] }) {
  if (!privateDetails) return null;
  const { name, task } = describeRole(privateDetails, names);
  return (
    <section className="mole-role" aria-live="polite">
      <p>Du bist</p>
      <b>{name}</b>
      <p>{task}</p>
      <small>
        Vergessen? <kbd>W</kbd> halten
      </small>
    </section>
  );
}

/** What each half of the planks looks like to this player. */
type Look = "rotten" | "good" | "unknown";

function Advice({
  play,
  watch,
  names,
}: Props & { readonly names: readonly string[] }) {
  // It changes seldom, and React compares texts by their content.
  const advice = useMoment(play, (moment) => {
    const { kind, rotten, text } = advise(watch, moment, names);
    return [kind, rotten, text].join("|");
  });
  // Every gate begins with a new element, even if it is on the same side.
  const gate = useMoment(play, (moment) => watch.findGates(moment).length);
  const [kind = "", rotten = "0", text = ""] = advice.split("|");
  return (
    <p
      className={`advice says-${kind.toLowerCase()}`}
      key={`${gate} ${text}`}
      aria-live="polite"
    >
      {(kind === "KNOW" || kind === "TRUST") && (
        <PlankPicture rotten={Number(rotten) as Side} />
      )}
      <span>{text}</span>
    </p>
  );
}

function PlankPicture({ rotten }: { rotten: Side }) {
  const lookOf = (side: Side): Look =>
    rotten === 0 ? "unknown" : side === rotten ? "rotten" : "good";
  return (
    <i className="planks" aria-hidden="true">
      <i className={lookOf(-1)}>{signs[lookOf(-1)] || arrows[-1]}</i>
      <i className={lookOf(1)}>{signs[lookOf(1)] || arrows[1]}</i>
    </i>
  );
}

const signs: Readonly<Record<Look, string>> = {
  rotten: "X",
  good: "",
  unknown: "?",
};

/** What somebody did at every gate so far. That is all the evidence there is. */
export function createCardNote(watch: MoleWatch): ComponentType<CardNoteProps> {
  return function MoleCardNote({ play, position }) {
    const marks = useMoment(play, (moment) =>
      watch.listMarks(position, moment).join(),
    );
    return <Marks marks={marks} />;
  };
}

function Marks({ marks }: { marks: string }) {
  const list = marks === "" ? [] : (marks.split(",") as Mark[]);
  return (
    <span className="mole-marks" role="img" aria-label={describeMarks(list)}>
      {list.map((mark, gate) => (
        <i key={gate} className={mark.toLowerCase()} />
      ))}
    </span>
  );
}

function Accusation({
  play,
  watch,
  contenders,
}: Props & { readonly contenders: readonly Contender[] }) {
  const timeLeft = useMoment(
    play,
    (moment) => Math.round(watch.findTimeLeft(moment) * 80) / 80,
  );
  // A text, because React compares those by their content.
  const accused = useMoment(play, (moment) =>
    contenders.map((_, at) => watch.findAccused(at, moment)).join(),
  )
    .split(",")
    .map(Number);
  const { own } = play;
  const target = contenders[accused[own] ?? -1];
  const needed = countNeededFingers(contenders.length);
  const isPair = countSmallerTeam(contenders.length) > 1;
  return (
    <section className="mole-accusation">
      <header>
        <h2>{isPair ? "Wer sind die Maulwürfe?" : "Wer ist der Maulwurf?"}</h2>
        {own >= 0 && (
          <p>
            <kbd>←</kbd> <kbd>→</kbd>{" "}
            {target ? `Du zeigst auf ${target.name}` : "Such dir einen aus!"}
          </p>
        )}
      </header>
      <ul className={contenders.length > 4 ? "narrow" : ""}>
        {contenders.map(({ name, character }, position) => (
          <li
            key={position}
            style={figureStyleOf(character)}
            className={[
              position === own && "own",
              own >= 0 && accused[own] === position && "target",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            <Portrait character={character} />
            <b>{position === own ? "Du" : name}</b>
            <SuspectMarks play={play} watch={watch} position={position} />
            <p className="fingers">
              {contenders
                .filter((_, other) => accused[other] === position)
                .map((one) => (
                  <span key={one.figure} style={figureStyleOf(one.character)}>
                    {one.figure === contenders[own]?.figure ? "Du" : one.name}
                  </span>
                ))}
            </p>
          </li>
        ))}
      </ul>
      <p className="needed">
        Zeigen {needed} Ehrliche richtig, hat die Bande gewonnen
      </p>
      <span className="time" style={{ width: `${timeLeft * 100}%` }} />
    </section>
  );
}

function SuspectMarks({ play, watch, position }: Props & { position: number }) {
  const marks = useMoment(play, (moment) =>
    watch.listMarks(position, moment).join(),
  );
  return <Marks marks={marks} />;
}
