import { Fragment } from "react";
import { hasFallen } from "../../../shared/movement.ts";
import type { Contender } from "../contender.ts";
import { figureStyleOf } from "../../characters.ts";
import { Crown, ScoreBar, ScoreNumber } from "./CardScore.tsx";
import type { Play } from "./play.ts";
import { Portrait } from "./Portrait.tsx";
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
}: {
  play: Play;
  contenders: readonly Contender[];
  /** The figures everybody waits for. Only during the explanation. */
  unready: readonly number[] | undefined;
}) {
  const { teams } = play.round;
  const isNarrow = contenders.length > mostWideCards;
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
        />
      );
    });
  return (
    <div className={isNarrow ? "player-cards narrow" : "player-cards"}>
      {!teams && (
        <ul aria-label="Wer mitspielt">{listCards([...contenders.keys()])}</ul>
      )}
      {teams?.map(({ name, positions }, number) => (
        <Fragment key={name}>
          {number > 0 && <b className="versus">gegen</b>}
          {/* Larger teams get more room, so that all cards are equally wide. */}
          <div className="team" style={{ flexGrow: positions.length }}>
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
}: {
  play: Play;
  contender: Contender;
  position: number;
  /** Missing once the game has begun. */
  isUnready: boolean | undefined;
}) {
  const isOut = useMoment(play, ({ pawns }) => {
    const pawn = pawns[position];
    return pawn !== undefined && hasFallen(pawn);
  });
  const text = useGlance(play, (moment) =>
    play.round.describePawn(position, moment),
  );
  const readiness = isUnready ? "liest noch" : "ist bereit";
  const isOwn = position === play.own;
  // The points of a team stand at the top, once for all of them.
  const hasScore = play.feedback.hasScores && !play.round.teams;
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
        <p>{isUnready === undefined ? text : readiness}</p>
      </div>
      {hasScore && isUnready === undefined && (
        <>
          <ScoreNumber play={play} side={position} />
          <ScoreBar play={play} side={position} />
          <Crown play={play} side={position} />
        </>
      )}
    </li>
  );
}
