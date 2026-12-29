import { figureStyleOf } from "../../characters.ts";
import type { Contender } from "../contender.ts";
import type { RoundBreak } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import type { Play } from "./play.ts";
import { useMoment } from "./use-play.ts";

/**
 * Only in duels: who got the point, why, and what comes next. Lies between the
 * two cards and points at whoever it is good for, so that the figures above stay
 * in sight. Before the first round, it says what everything is about.
 */
export function BreakSign({
  play,
  contenders,
  goal,
  stake,
}: {
  play: Play;
  contenders: readonly Contender[];
  goal: string;
  /** How much cash changes hands. Missing if it does not count. */
  stake: number | undefined;
}) {
  const names = contenders.map(({ name }) => name);
  const { readBreak } = play.round;
  // A text, because React compares those by their content.
  const text = useMoment(play, (moment) => {
    if (!readBreak) return "";
    const sign = findSign(readBreak, moment, names, goal);
    return sign ? JSON.stringify(sign) : "";
  });
  const sign = text ? (JSON.parse(text) as RoundBreak) : undefined;
  const winner = sign?.winner;
  const money = sign && describeStake(sign, stake);
  return (
    <div className="break-sign" role="status">
      {sign && (
        <div
          // A new element starts its movement from the beginning.
          key={sign.kind + sign.title}
          data-kind={sign.kind}
          data-winner={winner}
          style={
            winner === undefined
              ? undefined
              : figureStyleOf(contenders[winner]?.character ?? 0)
          }
        >
          <b>{sign.title}</b>
          <span>{sign.reason}</span>
          {(sign.outlook ?? money) && <em>{sign.outlook ?? money}</em>}
        </div>
      )}
    </div>
  );
}

function findSign(
  readBreak: NonNullable<Play["round"]["readBreak"]>,
  moment: Moment,
  names: readonly string[],
  goal: string,
): RoundBreak | undefined {
  if (moment.phase === "COUNTDOWN") {
    return {
      kind: "START",
      title: `${names[0]} gegen ${names[1]}`,
      reason: goal,
    };
  }
  return moment.phase === "PLAYING" ? readBreak(moment, names) : undefined;
}

/** Everybody has to know it at the beginning, and when it gets serious. */
function describeStake(
  { kind, isDecisive }: RoundBreak,
  stake: number | undefined,
): string | undefined {
  if (stake === undefined) return undefined;
  if (kind === "START") return `Es geht um ${stake} Kohle.`;
  return isDecisive ? `Jetzt geht es um die ${stake} Kohle.` : undefined;
}
