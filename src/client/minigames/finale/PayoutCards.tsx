import { Fragment } from "react";
import { placementsIn } from "../../../shared/prizes.ts";
import { figureStyleOf } from "../../characters.ts";
import type { Contender } from "../contender.ts";
import { Portrait } from "../frame/Portrait.tsx";
import { useGlance, useMoment } from "../frame/use-play.ts";
import { teamStyleOf } from "../frame/teams.ts";
import type { FinaleProps } from "./Finale.tsx";

/** As in `PlayerCards`: with more of them, they have to be narrower. */
const mostWideCards = 4;

/** Who got how far, and what it was worth. In the places of the usual cards. */
export function PayoutCards({ play, show, contest, contenders }: FinaleProps) {
  const { teams } = play.round;
  const { ranking = [], prizes = [] } = contest;
  const placements = placementsIn(ranking, teams !== undefined);
  const listCards = (positions: readonly number[]) =>
    positions.map((position) => {
      const contender = contenders[position];
      if (!contender) return null;
      return (
        <PayoutCard
          key={contender.figure}
          play={play}
          show={show}
          contender={contender}
          position={position}
          placement={placements.get(contender.figure) ?? 0}
          prize={prizes[position] ?? 0}
        />
      );
    });
  const isNarrow = contenders.length > mostWideCards;
  return (
    <div
      className={`player-cards payout-cards ${isNarrow ? "narrow" : ""}`}
      role="group"
      aria-label="Was es dafür gibt"
    >
      {!teams && <ul>{listCards([...contenders.keys()])}</ul>}
      {teams?.map(({ name, positions }, number) => (
        <Fragment key={name}>
          {number > 0 && <b className="versus">gegen</b>}
          <div
            className="team"
            data-team={number}
            style={{ flexGrow: positions.length, ...teamStyleOf(number) }}
          >
            <ul aria-label={name}>{listCards(positions)}</ul>
          </div>
        </Fragment>
      ))}
    </div>
  );
}

function PayoutCard({
  play,
  show,
  contender: { character, name, cash },
  position,
  placement,
  prize,
}: Pick<FinaleProps, "play" | "show"> & {
  contender: Contender;
  position: number;
  placement: number;
  /** Less than nothing for whoever has to pay. */
  prize: number;
}) {
  const result = useGlance(play, (moment) =>
    play.round.describePawn(position, moment),
  );
  const paid = useMoment(play, () => show.countPaid(position));
  const isOwn = position === play.own;
  const classes = [
    isOwn && "own",
    placement === 1 && "first",
    prize !== 0 && paid === prize && "paid",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <li className={classes} style={figureStyleOf(character)}>
      <Portrait character={character} />
      <span className="placement">
        {placement}.<span className="for-ears"> Platz</span>
      </span>
      <div>
        <b>{name}</b>
        <p>{result}</p>
      </div>
      <strong className="payout" data-payout={position}>
        <span className={paid < 0 ? "loss" : ""}>{writeAmount(paid)}</span>
        <small>{cash === undefined ? "Kohle" : `= ${cash + paid} Kohle`}</small>
      </strong>
    </li>
  );
}

/** With a real minus sign, which is as wide as the plus. */
function writeAmount(amount: number): string {
  return amount < 0 ? `−${-amount}` : `+${amount}`;
}
