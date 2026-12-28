import { Crown, ScoreBar, ScoreNumber } from "./CardScore.tsx";
import type { Play } from "./play.ts";
import { teamStyleOf } from "./teams.ts";

/** Both teams against each other, where everybody looks for it: at the top. */
export function TeamScores({ play }: { play: Play }) {
  const { teams } = play.round;
  if (!teams || !play.feedback.hasScores) return null;
  return (
    <div className="team-scores" role="group" aria-label="Spielstand">
      {teams.map(({ name, positions }, side) => (
        <div
          key={name}
          className={positions.includes(play.own) ? "own" : ""}
          style={teamStyleOf(side)}
          data-team={side}
          data-score-side={side}
        >
          <b>{positions.includes(play.own) ? "Ihr" : name}</b>
          <ScoreNumber play={play} side={side} />
          <Crown play={play} side={side} />
          <ScoreBar play={play} side={side} />
        </div>
      ))}
    </div>
  );
}
