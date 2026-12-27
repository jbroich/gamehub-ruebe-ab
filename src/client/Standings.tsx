import type { BoardView } from "../shared/board.ts";
import { gang } from "../shared/gang.ts";
import { characterOf } from "./characters.ts";
import type { PlayerView } from "../shared/messages.ts";
import { areaOf } from "./news.ts";

/** Who has how much, and what everybody is up to. */
export function Standings({
  board,
  players,
}: {
  board: BoardView;
  players: PlayerView[];
}) {
  return (
    <section className="panel standings">
      <h1>
        Runde {board.round} von {board.rounds}
      </h1>
      <table>
        <thead>
          <tr>
            <th scope="col">Wer</th>
            <th scope="col">Reviere</th>
            <th scope="col">Kohle</th>
          </tr>
        </thead>
        <tbody>
          {board.figures.map((figure, number) => {
            const player = players.find((one) => one.figure === number);
            const turfs = board.turfs.filter(({ owner }) => owner === number);
            return (
              <tr
                key={number}
                data-figure={gang[characterOf(players, number)]?.id}
              >
                <th scope="row">
                  <b>{player?.name}</b>
                  {player?.you && " (du)"}
                  <span>
                    {player && describeRole(player, number)}
                    {areaOf(figure.pad)}
                    {figure.deciding && ", grübelt"}
                  </span>
                </th>
                <td>{turfs.length}</td>
                <td>{figure.cash}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

function describeRole(player: PlayerView, figure: number): string {
  if (player.bot) return "Bot · ";
  const name = gang[player.character ?? figure]?.name;
  return player.present ? `${name} · ` : `${name}, Bot springt ein · `;
}
