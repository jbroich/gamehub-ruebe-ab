import { awardKinds, type BoardView } from "../shared/board.ts";
import type { RankedPlayer } from "../shared/messages.ts";
import { awardTexts } from "./items.ts";
import { BackToLobby, Sheet } from "./Sheet.tsx";

export function FinalRanking({
  ranking,
  board,
}: {
  ranking: RankedPlayer[];
  board: BoardView;
}) {
  const { awards = [] } = board;
  return (
    <Sheet title="Feierabend!">
      <ol className="gang final">
        {ranking.map((player) => {
          const { figure, name, placement, turfCount, cash } = player;
          const own = awards.filter(({ figures }) => figures.includes(figure));
          const { length: towerCount } = board.turfs.filter(
            ({ owner, isExtended }) => owner === figure && isExtended,
          );
          return (
            <li key={figure} className={player.placement === 1 ? "here" : ""}>
              <b>{placement === undefined ? name : `${placement}. ${name}`}</b>
              {player.you && " (du)"}
              <span>
                {turfCount} {turfCount === 1 ? "Revier" : "Reviere"}, {cash}{" "}
                Kohle{describeAbsence(player)}
              </span>
              {towerCount > 0 && (
                <span>
                  Davon doppelt: {towerCount}{" "}
                  {towerCount === 1 ? "Wachturm" : "Wachtürme"}
                </span>
              )}
              {own.length > 0 && (
                <span>
                  Davon geschenkt:{" "}
                  {own.map(({ award }) => awardTexts[award].title).join(", ")}
                </span>
              )}
            </li>
          );
        })}
      </ol>
      {awards.length > 0 && (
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
              <th scope="row">{awardTexts[award].unit}</th>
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

function describeAbsence({ bot, joined, finished }: RankedPlayer): string {
  if (bot) return ". Bot, außer Konkurrenz";
  if (!joined) return ". Nie aufgetaucht, ein Bot hat geschuftet";
  return finished ? "" : ". Nicht bis zum Schluss dabei";
}
