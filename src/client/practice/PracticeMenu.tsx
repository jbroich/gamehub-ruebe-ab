import { minigames } from "../../server/minigames/list.ts";
import type {
  Minigame,
  MinigameKind,
} from "../../server/minigames/minigame.ts";
import { minigames as looks } from "../minigames/list.ts";
import "./practice.css";

const kinds: readonly (readonly [MinigameKind, string])[] = [
  ["EVERYONE", "Alle gegen alle"],
  ["EVEN_TEAMS", "Zwei gleich große Teams"],
  ["UNEVEN_TEAMS", "Wenige gegen viele"],
  ["DUEL", "Duelle"],
];

/** Every minigame there is, by kind and then by name. */
export const practiceGroups = kinds.map(([kind, name]) => ({
  kind,
  name,
  games: minigames
    .filter((game) => game.kind === kind && looks[game.id])
    .toSorted((a, b) => titleOf(a).localeCompare(titleOf(b), "de")),
}));

function titleOf({ id }: Minigame): string {
  return looks[id]?.title ?? id;
}

export function PracticeMenu({ choose }: { choose: (game: Minigame) => void }) {
  return practiceGroups.map(({ kind, name, games }) => (
    <section key={kind} className="practice-kind">
      <h2>
        {name} <small>{games.length}</small>
      </h2>
      <ul>
        {games.map((game) => (
          <li key={game.id}>
            <button type="button" onClick={() => choose(game)}>
              <strong>{titleOf(game)}</strong>
              <span>{looks[game.id]?.motto}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  ));
}
