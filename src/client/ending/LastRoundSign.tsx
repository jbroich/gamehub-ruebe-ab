import type { CSSProperties } from "react";
import { type BoardView, rules } from "../../shared/board.ts";
import type { PlayerView } from "../../shared/messages.ts";
import { characterOf, figureStyleOf } from "../characters.ts";
import { Portrait } from "../minigames/frame/Portrait.tsx";
import { nameOf } from "../news.ts";
import "./last-round.css";
import { describeTurfs } from "./show-texts.ts";
import { listStandings, type Standing } from "./standing.ts";
import { TurfIcon } from "./TurfIcon.tsx";

/** More flags than this do not fit next to a name, so the number has to do. */
const mostFlags = 9;

/** Before the last round, everybody sees where they stand. */
export function LastRoundSign({
  board,
  players,
}: {
  board: BoardView;
  players: readonly PlayerView[];
}) {
  const standings = listStandings(board);
  return (
    <section className="last-round" role="status">
      <h2>Letzte Runde!</h2>
      <ol>
        {standings.map(({ figure, place, turfCount }) => (
          <li
            key={figure}
            className={figure === board.you ? "own" : ""}
            style={
              {
                ...figureStyleOf(characterOf(players, figure)),
              } as CSSProperties
            }
          >
            <em>{place}.</em>
            <Portrait character={characterOf(players, figure)} />
            <b>{figure === board.you ? "Du" : nameOf(players, figure)}</b>
            <span aria-hidden="true">
              {Array.from(
                { length: turfCount > mostFlags ? 0 : turfCount },
                (_, i) => (
                  <TurfIcon key={i} />
                ),
              )}
            </span>
            <strong>
              {turfCount}
              <span className="for-ears"> Reviere</span>
            </strong>
          </li>
        ))}
      </ol>
      <p>{encourage(standings, board.you)}</p>
    </section>
  );
}

const amounts = ["kein Revier", "ein Revier", "zwei Reviere"];

/** Nobody has lost before the last turf is given away. */
export function encourage(standings: readonly Standing[], you: number): string {
  const gifts = amounts[rules.awardCount] ?? describeTurfs(rules.awardCount);
  const prospect = `Nach der Runde verschenkt Kresse noch ${gifts}!`;
  const own = standings.find(({ figure }) => figure === you);
  const best = standings[0]?.turfCount ?? 0;
  const missing = best - (own?.turfCount ?? 0);
  if (own?.place === 1) return `Noch ist nichts sicher: ${prospect}`;
  if (missing === 0) return `Du bist ganz knapp dran. ${prospect}`;
  return `Dir ${missing === 1 ? "fehlt" : "fehlen"} ${describeTurfs(missing)}. ${prospect}`;
}
