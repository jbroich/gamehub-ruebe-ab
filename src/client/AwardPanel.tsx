import type { BoardView } from "../shared/board.ts";
import type { PlayerView } from "../shared/messages.ts";
import { characterOf, figureStyleOf } from "./characters.ts";
import { awardTexts } from "./items.ts";
import { nameOf } from "./news.ts";

/** The show after the last round: a title, a drum roll and whoever gets it. */
export function AwardPanel({
  board: { awarding, awards = [] },
  players,
}: {
  board: BoardView;
  players: readonly PlayerView[];
}) {
  const given = awarding ? undefined : awards.at(-1);
  const award = awarding ?? given?.award;
  if (!award) return null;
  const { title, reason, unit } = awardTexts[award];
  return (
    <section key={award} className="panel award" role="status">
      <p>Ein Revier obendrauf</p>
      <h2>{title}</h2>
      <p>{reason}</p>
      {given ? (
        <>
          <ul>
            {given.figures.map((figure) => (
              <li
                key={figure}
                style={figureStyleOf(characterOf(players, figure))}
              >
                {nameOf(players, figure)}
              </li>
            ))}
          </ul>
          <p>
            {given.count} {unit}
          </p>
        </>
      ) : (
        <p className="drum-roll">
          <span className="for-ears">Trommelwirbel</span>
          <i />
          <i />
          <i />
          <i />
          <i />
        </p>
      )}
    </section>
  );
}
