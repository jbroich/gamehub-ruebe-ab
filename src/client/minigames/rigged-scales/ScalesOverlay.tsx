import type { ComponentType } from "react";
import {
  countHeld,
  countResting,
  distort,
  findWeight,
  isRevealed,
  readPointer,
  riggedScales as rules,
  type RiggedScalesDetails,
} from "../../../shared/minigames/rigged-scales.ts";
import type { Play } from "../frame/play.ts";
import { useMoment } from "../frame/use-play.ts";
import type { OverlayProps } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import "./rigged-scales.css";
import {
  describeError,
  describeFault,
  describeSum,
  formatGrams,
  readRound,
  sortResults,
} from "./words.ts";

type ReadDetails = () => RiggedScalesDetails;

/** When to let go, and right next to it what the own scale shows. */
export function createScalesOverlay(
  readDetails: ReadDetails,
): ComponentType<OverlayProps> {
  return function ScalesOverlay({ play, contenders }) {
    const isVisible = useMoment(play, ({ phase }) => phase === "PLAYING");
    const isOver = useMoment(play, (moment) => {
      const round = readRound(readDetails(), moment.step);
      return round !== undefined && isRevealed(round, moment.seenStep);
    });
    if (!isVisible) return null;
    return (
      <section className="scales-slip" aria-label="Die Bestellung">
        {isOver ? (
          <Bill play={play} readDetails={readDetails} contenders={contenders} />
        ) : (
          <Order play={play} readDetails={readDetails} />
        )}
      </section>
    );
  };
}

interface Props {
  readonly play: Play;
  readonly readDetails: ReadDetails;
}

function useTarget({ play, readDetails }: Props): string {
  return useMoment(play, ({ step }) =>
    formatGrams(readRound(readDetails(), step)?.target ?? 0),
  );
}

function Order({ play, readDetails }: Props) {
  const sum = useMoment(play, ({ step }) => {
    const round = readRound(readDetails(), step);
    return round ? describeSum(round) : "";
  });
  const stop = useMoment(play, ({ step }) => {
    const round = readRound(readDetails(), step);
    return formatGrams(round ? distort(round.target, round.fault) : 0);
  });
  const fault = useMoment(play, ({ step }) => {
    const round = readRound(readDetails(), step);
    return round ? describeFault(round) : "";
  });
  const isRigged = useMoment(
    play,
    ({ step }) => readRound(readDetails(), step)?.fault.kind !== "NONE",
  );
  return (
    <>
      <p className="wanted">
        <span>{sum}</span>
        <b>Stopp bei {stop}</b>
      </p>
      {play.own >= 0 && <OwnScale play={play} readDetails={readDetails} />}
      <p className={isRigged ? "fault rigged" : "fault"}>{fault}</p>
    </>
  );
}

function OwnScale({ play, readDetails }: Props) {
  const read = <Value,>(
    { pawns, step }: Moment,
    find: (
      pawn: NonNullable<(typeof pawns)[number]>,
      round: NonNullable<ReturnType<typeof readRound>>,
    ) => Value,
    otherwise: Value,
  ): Value => {
    const round = readRound(readDetails(), step);
    const pawn = pawns[play.own];
    return round && pawn ? find(pawn, round) : otherwise;
  };
  const shown = useMoment(play, (moment) =>
    read(moment, (pawn, round) => formatGrams(readPointer(pawn, round)), ""),
  );
  const state = useMoment(play, (moment) =>
    read(
      moment,
      (pawn, round) => {
        if (findWeight(pawn, round) === undefined) return "tipped";
        if (countResting(pawn) > 0) return "done";
        return countHeld(pawn) > 0 ? "filling" : "empty";
      },
      "empty",
    ),
  );
  return (
    <p className={`own ${state}`}>
      <span>Deine Waage zeigt</span>
      <b>{state === "tipped" ? "Verkippt!" : shown}</b>
    </p>
  );
}

/** What everybody really had, and who gets the point for it. */
function Bill({
  play,
  readDetails,
  contenders,
}: Props & Pick<OverlayProps, "contenders">) {
  const target = useTarget({ play, readDetails });
  // Nothing about a bill changes anymore, so the number of the round is enough.
  useMoment(play, ({ step }) => readRound(readDetails(), step)?.from ?? 0);
  const details = readDetails();
  const round = readRound(details, play.moment.step);
  if (!round) return null;
  const lines = sortResults(details, round);
  const number = details.rounds.indexOf(round) + 1;
  return (
    <div className="bill">
      <p className="wanted">
        <span>
          Runde {number} von {rules.roundCount}: gesucht waren
        </span>
        <b>{target}</b>
      </p>
      <ol>
        {lines.map(({ position, weight, isWinner }) => (
          <li
            key={position}
            className={`${isWinner ? "winner" : ""} ${position === play.own ? "mine" : ""}`}
          >
            <span>{contenders[position]?.name}</span>
            <b>{weight === undefined ? "–" : formatGrams(weight)}</b>
            <span>{describeError(weight, round.target)}</span>
            <em>{isWinner ? "+1 Punkt" : ""}</em>
          </li>
        ))}
      </ol>
      {!lines.some(({ isWinner }) => isWinner) && (
        <p className="fault">Kein Punkt. Und das nennt sich Großmarkt.</p>
      )}
    </div>
  );
}
