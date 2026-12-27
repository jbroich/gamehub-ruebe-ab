import { Fragment } from "react";
import { hasFallen } from "../../../shared/movement.ts";
import type { Contender } from "../contender.ts";
import { figureStyleOf } from "../../characters.ts";
import type { Team } from "../minigame.ts";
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
}: {
  play: Play;
  contenders: readonly Contender[];
}) {
  const { teams } = play.round;
  const alone: Team = { name: "Wer mitspielt", positions: [] };
  const groups = teams ?? [{ ...alone, positions: [...contenders.keys()] }];
  const isNarrow = contenders.length > mostWideCards;
  return (
    <div className={isNarrow ? "player-cards narrow" : "player-cards"}>
      {groups.map(({ name, positions }, index) => (
        <Fragment key={name}>
          {index > 0 && <b className="versus">gegen</b>}
          {/* Larger teams get more room, so that all cards are equally wide. */}
          <ul aria-label={name} style={{ flexGrow: positions.length }}>
            {positions.map((position) => {
              const contender = contenders[position];
              if (!contender) return null;
              return (
                <PlayerCard
                  key={contender.figure}
                  play={play}
                  contender={contender}
                  position={position}
                />
              );
            })}
          </ul>
        </Fragment>
      ))}
    </div>
  );
}

function PlayerCard({
  play,
  contender: { character, name },
  position,
}: {
  play: Play;
  contender: Contender;
  position: number;
}) {
  const isOut = useMoment(play, ({ pawns }) => {
    const pawn = pawns[position];
    return pawn !== undefined && hasFallen(pawn);
  });
  const text = useGlance(play, (moment) =>
    play.round.describePawn(position, moment),
  );
  const isOwn = position === play.own;
  const classes = [isOwn && "own", isOut && "out"].filter(Boolean).join(" ");
  return (
    <li className={classes} style={figureStyleOf(character)}>
      <Portrait character={character} />
      <div>
        <b>{name}</b>
        {isOwn && <span className="for-ears"> (du)</span>}
        <p>{text}</p>
      </div>
    </li>
  );
}
