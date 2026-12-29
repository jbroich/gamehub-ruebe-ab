import type { BoardEvent } from "../shared/board.ts";
import type { PlayerView } from "../shared/messages.ts";
import { characterOf, figureStyleOf } from "./characters.ts";
import { describeSides, nameOf } from "./news.ts";

/** First that a game comes for everybody, and then who is with whom. */
export function StewHeadline({
  event,
  players,
}: {
  event: Extract<BoardEvent, { type: "STEW_STARTED" | "TEAMS_DRAWN" }>;
  players: readonly PlayerView[];
}) {
  if (event.type === "STEW_STARTED") {
    return (
      <p className="headline stew" aria-hidden="true">
        Eintopf!
        <small>Alle rein, sofort.</small>
      </p>
    );
  }
  const isYou = (figure: number) =>
    players.some((player) => player.you && player.figure === figure);
  return (
    <div key="teams" className="headline stew" aria-hidden="true">
      {describeSides(event.teams)}
      {event.teams ? "!" : "."}
      {event.teams && (
        <div className="sides">
          {event.teams.map((team, side) => (
            <p key={side}>
              {side > 0 && <b>gegen</b>}
              {team.map((figure) => (
                <span
                  key={figure}
                  className={isYou(figure) ? "own" : ""}
                  style={figureStyleOf(characterOf(players, figure))}
                >
                  {isYou(figure) ? "Du" : nameOf(players, figure)}
                </span>
              ))}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
