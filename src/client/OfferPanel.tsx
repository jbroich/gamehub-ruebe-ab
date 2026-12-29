import type { PlayerView } from "../shared/messages.ts";
import { characterOf, figureStyleOf } from "./characters.ts";
import { ItemIcon } from "./ItemIcon.tsx";
import { Portrait } from "./minigames/frame/Portrait.tsx";
import { nameOf } from "./news.ts";
import type { Offer } from "./offers.ts";
import { PadSign } from "./PadSign.tsx";

/**
 * Shows everybody else what somebody has to choose from, and what they took. In
 * the place of the own question, but without anything to press.
 */
export function OfferPanel({
  offer: { figure, title, options, chosen },
  players,
}: {
  offer: Offer;
  players: readonly PlayerView[];
}) {
  const character = characterOf(players, figure);
  const name = nameOf(players, figure);
  return (
    <section
      className="panel offer"
      aria-label={`${name}: ${title}`}
      style={figureStyleOf(character)}
    >
      <header>
        <Portrait character={character} />
        <p>
          <b>{name}</b>
          {title}
        </p>
      </header>
      <ul>
        {options.map(({ label, detail, item, pads }, position) => (
          <li
            key={position}
            className={
              chosen === undefined
                ? undefined
                : position === chosen
                  ? "chosen"
                  : "left"
            }
          >
            {item && <ItemIcon item={item} />}
            <b>
              {pads?.map((kind) => (
                <PadSign key={kind} kind={kind} />
              ))}
              {label}
              {position === chosen && (
                <span className="for-ears">, gewählt</span>
              )}
            </b>
            {detail && <small>{detail}</small>}
          </li>
        ))}
      </ul>
    </section>
  );
}
