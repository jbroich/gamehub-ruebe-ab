import { Countdown } from "../../Countdown.tsx";
import type { Contender } from "../contender.ts";
import type { Minigame } from "../minigame.ts";

/** What the player has to know before it starts. */
export function Explanation({
  minigame: { explanation, keys },
  isWatching,
  remainingMs,
  receivedAt,
}: {
  minigame: Minigame;
  isWatching: boolean;
  remainingMs: number;
  receivedAt: number;
}) {
  return (
    <section className="minigame-panel">
      <h2>So läuft das</h2>
      <p>{explanation}</p>
      {isWatching ? (
        <p>Du schaust diesmal nur zu.</p>
      ) : (
        <dl>
          {keys.map(({ keys: names, meaning }) => (
            <div key={names}>
              <dt>{names}</dt>
              <dd>{meaning}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="starts-in">
        <span>Los geht’s in</span>
        <Countdown
          remainingMs={remainingMs}
          receivedAt={receivedAt}
          className="seconds"
        />
      </div>
    </section>
  );
}

/** Who won, and what is left of the others. */
export function Ranking({
  ranking,
  contenders,
  verdicts,
}: {
  /** Numbers of figures from best to worst, equal ones share a group. */
  ranking: readonly (readonly number[])[];
  contenders: readonly Contender[];
  verdicts: Minigame["verdicts"];
}) {
  const list = new Intl.ListFormat("de");
  const nameOf = (figure: number) =>
    contenders.find((contender) => contender.figure === figure)?.name ?? "";
  return (
    <section className="minigame-panel">
      <h2>Ergebnis</h2>
      <ol className="placements">
        {ranking.map((group, index) => {
          const placement = ranking.slice(0, index).flat().length + 1;
          const isWinner = placement === 1;
          return (
            <li key={index} className={isWinner ? "winner" : ""}>
              <b>
                {placement}. {list.format(group.map(nameOf))}
              </b>
              <span>{isWinner ? verdicts.winner : verdicts.others}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
