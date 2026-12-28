import type { ComponentType } from "react";
import {
  type Good,
  goods,
  sumUp,
} from "../../../shared/minigames/black-market.ts";
import type { Play } from "../frame/play.ts";
import { useMoment } from "../frame/use-play.ts";
import type { OverlayProps } from "../minigame.ts";
import "./black-market.css";
import { GoodIcon } from "./GoodIcon.tsx";
import { findProfit, type MarketWatch, type Slot } from "./market-watch.ts";
import { formatValue, goodNames, valueOf } from "./words.ts";

/** What is in the crate, as far as this player knows, and what to do about it. */
export function createBlackMarketOverlay(
  watch: MarketWatch,
): ComponentType<OverlayProps> {
  return function BlackMarketOverlay({ play, contenders }) {
    const isVisible = useMoment(
      play,
      (moment) =>
        moment.phase === "PLAYING" && watch.findSlots(moment).length > 0,
    );
    if (!isVisible) return null;
    return (
      <section className="black-market" aria-label="Die Kiste">
        <Slots play={play} watch={watch} />
        <Outcome play={play} watch={watch} contenders={contenders} />
        <Bid play={play} watch={watch} />
      </section>
    );
  };
}

interface Props {
  readonly play: Play;
  readonly watch: MarketWatch;
}

function Slots({ play, watch }: Props) {
  // A text, because React compares those by their content.
  const text = useMoment(play, (moment) =>
    JSON.stringify(watch.findSlots(moment)),
  );
  const isOpen = useMoment(play, (moment) => Boolean(watch.findScene(moment)));
  const slots = JSON.parse(text) as Slot[];
  return (
    <ul className="slots">
      {slots.map(({ good, secrecy }, index) => (
        <li
          key={`${index} ${secrecy}`}
          className={classOf(good, secrecy)}
          aria-label={good && `${goodNames[good]} ${valueOf(good)}`}
        >
          {good ? <GoodIcon good={good} /> : <b className="unknown">?</b>}
          {good && <b className="value">{valueOf(good)}</b>}
          <span>{captionOf(good, secrecy, isOpen)}</span>
        </li>
      ))}
    </ul>
  );
}

function classOf(good: Good | undefined, secrecy: Slot["secrecy"]): string {
  const isRubbish = good !== undefined && goods[good] < 0;
  return `${secrecy.toLowerCase()} ${isRubbish ? "rubbish" : ""}`;
}

function captionOf(
  good: Good | undefined,
  secrecy: Slot["secrecy"],
  isOpen: boolean,
): string {
  if (secrecy === "MINE") return "nur für dich";
  if (!good) return "wer weiß";
  return isOpen ? goodNames[good] : "sehen alle";
}

/** The own bid, or what everybody waits for who only watches. */
function Bid({ play, watch }: Props) {
  const timeLeft = useMoment(play, (moment) => {
    const left = watch.findTimeLeft(moment);
    return left === undefined ? -1 : Math.round(left * 80) / 80;
  });
  const bid = useMoment(play, (moment) => watch.readOwnBid(moment)?.bid ?? -1);
  const isDone = useMoment(
    play,
    (moment) => watch.readOwnBid(moment)?.isDone ?? false,
  );
  if (timeLeft < 0) return null;
  return (
    <div className={isDone ? "bid done" : "bid"}>
      {bid < 0 ? (
        <p className="amount">Es wird geboten</p>
      ) : (
        <>
          <p className="amount">
            <kbd>←</kbd>
            <output>{bid}</output>
            <kbd>→</kbd>
          </p>
          <p className="hint">
            {isDone ? (
              "Steht. Pokerface."
            ) : (
              <>
                <kbd>Leertaste</kbd> {bid === 0 ? "passen" : "abgeben"}
              </>
            )}
          </p>
        </>
      )}
      <span className="time-left">
        <i style={{ width: `${timeLeft * 100}%` }} />
      </span>
    </div>
  );
}

/** The bill, once everything is on the table. */
function Outcome({
  play,
  watch,
  contenders,
}: Props & Pick<OverlayProps, "contenders">) {
  const isOpen = useMoment(play, (moment) => Boolean(watch.findScene(moment)));
  const isTotalKnown = useMoment(
    play,
    (moment) => watch.findScene(moment)?.isTotalKnown ?? false,
  );
  // Read from the scene that is on, which stays the same until both change.
  const sale = watch.findScene(play.moment)?.sale;
  if (!isOpen || !sale) return null;
  const { buyer } = sale;
  const worth = formatValue(sumUp(sale));
  const bid = sale.bids[buyer ?? -1];
  const name = contenders[buyer ?? -1]?.name ?? "Keiner";
  if (!isTotalKnown || bid === undefined) {
    return (
      <div className="outcome">
        <span>{name}</span>
        <b>{bid ?? (isTotalKnown ? worth : "–")}</b>
        <span>{bid === undefined ? "will sie haben" : "höchstes Gebot"}</span>
      </div>
    );
  }
  const profit = findProfit(sale);
  return (
    <div className={profit < 0 ? "outcome loss" : "outcome gain"}>
      <span>{name}</span>
      <b>{formatValue(profit)}</b>
      <span>
        Ware {worth}, Gebot {bid}
      </span>
    </div>
  );
}
