import {
  awardKinds,
  type BoardEvent,
  type BoardView,
} from "../../shared/board.ts";
import type { RankedPlayer } from "../../shared/messages.ts";
import { figureStyleOf } from "../characters.ts";
import { awardTexts } from "../items.ts";
import { Portrait } from "../minigames/frame/Portrait.tsx";
import { BackToLobby, Sheet } from "../Sheet.tsx";
import { findFacts } from "./facts.ts";
import "./final-page.css";
import { describeTurfs } from "./show-texts.ts";
import { TurfIcon } from "./TurfIcon.tsx";

/** What stays once the show is over: how it went, and what will be told. */
export function FinalPage({
  ranking,
  board,
  history,
}: {
  ranking: readonly RankedPlayer[];
  board: BoardView;
  history: readonly BoardEvent[];
}) {
  const { awards = [] } = board;
  const facts = findFacts(history, board.figures.length);
  // Nobody has to read how a tie is decided if there is none.
  const isClose = ranking.some(({ turfCount }, position) =>
    ranking.slice(position + 1).some((other) => other.turfCount === turfCount),
  );
  return (
    <Sheet title="Feierabend!">
      <ol className="final-ranking">
        {ranking.map((player) => {
          const { figure, character, name, turfCount, awardCount, cash } =
            player;
          // The hub only counts people. Here, everybody sees how it really went.
          const place = board.figures[figure]?.placement ?? player.placement;
          const own = awards.filter(({ figures }) => figures.includes(figure));
          const { length: towerCount } = board.turfs.filter(
            ({ owner, isExtended }) => owner === figure && isExtended,
          );
          return (
            <li
              key={figure}
              className={place === 1 ? "first" : ""}
              style={figureStyleOf(character)}
            >
              <strong>{place}. </strong>
              <Portrait character={character} />
              <b>
                {name}
                {player.you && " (du)"}
                {own.map(({ award }) => (
                  <em key={award}>{awardTexts[award].title}</em>
                ))}
              </b>
              <span className="holdings">
                {describeTurfs(turfCount)}, {cash} Kohle
              </span>
              <p>{describeAbsence(player) ?? facts[figure]}</p>
              <span
                className="turfs"
                title={
                  towerCount > 0 ? "Ein Wachturm zählt als zwei" : undefined
                }
                aria-hidden="true"
              >
                {Array.from({ length: turfCount }, (_, index) => (
                  <TurfIcon
                    key={index}
                    isGift={index >= turfCount - awardCount}
                  />
                ))}
              </span>
            </li>
          );
        })}
      </ol>
      {awards.length > 0 && isClose && (
        <p>Gleichstand? Gekauft schlägt geschenkt, danach zählt die Kohle.</p>
      )}
      <Tallies ranking={ranking} board={board} />
      <BackToLobby />
    </Sheet>
  );
}

/** What the server counted, for everybody who does not believe it. */
function Tallies({
  ranking,
  board: { tallies, awards = [] },
}: {
  ranking: readonly RankedPlayer[];
  board: BoardView;
}) {
  if (!tallies) return null;
  return (
    <details className="tallies">
      <summary>Wer hat was getrieben?</summary>
      <table>
        <thead>
          <tr>
            <td />
            {ranking.map(({ figure, name }) => (
              <th key={figure} scope="col">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {awardKinds.map((award) => (
            <tr
              key={award}
              className={
                awards.some((given) => given.award === award) ? "given" : ""
              }
            >
              <th scope="row">{awardTexts[award].label}</th>
              {ranking.map(({ figure }) => (
                <td key={figure}>{tallies[figure]?.[award] ?? 0}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

/** Whoever was not there gets no story, because a bot wrote it. */
function describeAbsence({ joined, finished }: RankedPlayer) {
  if (!joined) return "Nie aufgetaucht. Ein Bot hat geschuftet.";
  return finished ? undefined : "Nicht bis zum Schluss dabei.";
}
