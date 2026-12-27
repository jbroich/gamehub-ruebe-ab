import { gang } from "../shared/gang.ts";
import type { RankedPlayer } from "../shared/messages.ts";
import { BackToLobby, Sheet } from "./Sheet.tsx";

export function FinalRanking({ ranking }: { ranking: RankedPlayer[] }) {
  return (
    <Sheet title="Feierabend!">
      <ol className="gang final">
        {ranking.map((player) => {
          const { figure, character, name, placement, turfCount, cash } =
            player;
          return (
            <li
              key={figure}
              className={player.placement === 1 ? "here" : ""}
              data-figure={gang[character]?.id}
            >
              <b>{placement === undefined ? name : `${placement}. ${name}`}</b>
              {player.you && " (du)"}
              <span>
                {turfCount} {turfCount === 1 ? "Revier" : "Reviere"}, {cash}{" "}
                Kohle{describeAbsence(player)}
              </span>
            </li>
          );
        })}
      </ol>
      <BackToLobby />
    </Sheet>
  );
}

function describeAbsence({ bot, joined, finished }: RankedPlayer): string {
  if (bot) return ". Bot, außer Konkurrenz";
  if (!joined) return ". Nie aufgetaucht, ein Bot hat geschuftet";
  return finished ? "" : ". Nicht bis zum Schluss dabei";
}
