import { type CSSProperties, Fragment } from "react";
import { hasFallen } from "../../../shared/movement.ts";
import type { Contender } from "../contender.ts";
import { figureStyleOf } from "../../characters.ts";
import { Crown, ScoreBar, ScoreNumber } from "./CardScore.tsx";
import { describeReader } from "./LessonPanel.tsx";
import type { Play } from "./play.ts";
import { Portrait } from "./Portrait.tsx";
import { teamStyleOf } from "./teams.ts";
import { useGlance, useMoment } from "./use-play.ts";

/** With more than this, the cards have to be narrower to fit next to another. */
const mostWideCards = 4;

/**
 * Who takes part, and who is still in. In the order of the pawns, or with the
 * two teams next to each other.
 */
export function PlayerCards({
  play,
  contenders,
  unready,
  practicing = [],
}: {
  play: Play;
  contenders: readonly Contender[];
  /** The figures everybody waits for. Only during the explanation. */
  unready: readonly number[] | undefined;
  /** Those of them who try the game out meanwhile. */
  practicing?: readonly number[] | undefined;
}) {
  const { teams } = play.round;
  const isUnscored = useMoment(play, () => play.feedback.isUnscored);
  const classes = [
    "player-cards",
    contenders.length > mostWideCards && "narrow",
    isUnscored && "unscored",
  ];
  const listCards = (positions: readonly number[]) =>
    positions.map((position) => {
      const contender = contenders[position];
      if (!contender) return null;
      return (
        <PlayerCard
          key={contender.figure}
          play={play}
          contender={contender}
          position={position}
          isUnready={unready?.includes(contender.figure)}
          isPracticing={practicing.includes(contender.figure)}
        />
      );
    });
  return (
    <div className={classes.filter(Boolean).join(" ")}>
      {!teams && (
        <ul aria-label="Wer mitspielt">{listCards([...contenders.keys()])}</ul>
      )}
      {teams?.map(({ name, positions }, number) => (
        <Fragment key={name}>
          {number > 0 && <b className="versus">gegen</b>}
          {/* Larger teams get more room, so that all cards are equally wide. */}
          <div
            className="team"
            data-team={number}
            style={{ flexGrow: positions.length, ...teamStyleOf(number) }}
          >
            <b className="team-name" data-team={number} aria-hidden="true">
              {name}
            </b>
            <ul aria-label={name}>{listCards(positions)}</ul>
          </div>
        </Fragment>
      ))}
    </div>
  );
}

function PlayerCard({
  play,
  contender: { character, name },
  position,
  isUnready,
  isPracticing,
}: {
  play: Play;
  contender: Contender;
  position: number;
  /** Missing once the game has begun. */
  isUnready: boolean | undefined;
  isPracticing: boolean;
}) {
  const isOut = useMoment(play, ({ pawns }) => {
    const pawn = pawns[position];
    return pawn !== undefined && hasFallen(pawn);
  });
  const text = useGlance(play, (moment) =>
    play.round.describePawn(position, moment),
  );
  const { CardNote } = play.round;
  const readiness = describeReader(!isUnready, isPracticing);
  const isOwn = position === play.own;
  // The points of a team stand at the top, once for all of them.
  const hasScore = play.feedback.hasScores && !play.round.teams;
  const isTight = hasScore && isUnready === undefined;
  const classes = [isOwn && "own", isOut && "out"].filter(Boolean).join(" ");
  return (
    <li
      className={classes}
      style={figureStyleOf(character)}
      data-score-side={hasScore ? position : undefined}
    >
      <Portrait character={character} />
      <div>
        <b>{name}</b>
        {isOwn && <span className="for-ears"> (du)</span>}
        <p style={shrinkToFit(text)}>
          {isUnready === undefined ? text : readiness}
        </p>
        {CardNote && isUnready === undefined && (
          <CardNote play={play} position={position} />
        )}
      </div>
      {isTight && (
        <>
          <ScoreNumber play={play} side={position} />
          <ScoreBar play={play} side={position} />
          <Crown play={play} side={position} />
        </>
      )}
    </li>
  );
}

/** So many letters fit onto a card, in the usual size. */
const mostLetters = 10;

/** Longer words get smaller, because half a word tells nobody anything. */
function shrinkToFit({ length }: string): CSSProperties | undefined {
  if (length <= mostLetters) return undefined;
  return { "--shrink": (mostLetters / length).toFixed(2) } as CSSProperties;
}
