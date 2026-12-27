import type { ContestPhase } from "../shared/contest.ts";
import {
  createPlaygroundPawns,
  moveOnPlayground,
} from "../shared/playground.ts";
import type { Random } from "../shared/random.ts";
import type { Ranking } from "./board.ts";
import type { StartContest } from "./contest.ts";
import { Room } from "./room.ts";

const durations: { phase: ContestPhase; ms: number }[] = [
  { phase: "EXPLAINING", ms: 1500 },
  { phase: "COUNTDOWN", ms: 1500 },
  { phase: "PLAYING", ms: 4000 },
  { phase: "RANKING", ms: 3000 },
];

/**
 * TEMPORARY, until the first real minigame exists, see PLAN.md 1.4: everyone
 * runs around on an empty plane, and the ranking is drawn by lot.
 */
export const startStandIn: StartContest = (options) => {
  const { contestants, random, now: startedAt } = options;
  const { figures } = options.request;
  const ranking = drawRanking(figures, random);
  let now = startedAt;
  let room: Room | undefined;

  /** The current phase and when it ends. Missing once all are over. */
  function findPhase(): { phase: ContestPhase; endsAt: number } | undefined {
    let endsAt = startedAt;
    for (const { phase, ms } of durations) {
      endsAt += ms;
      if (now < endsAt) return { phase, endsAt };
    }
    return undefined;
  }

  return {
    get room() {
      return room;
    },
    get view() {
      const { phase, endsAt } = findPhase() ?? {
        phase: "RANKING",
        endsAt: now,
      };
      return {
        game: "stand-in",
        phase,
        remainingMs: endsAt - now,
        figures,
        ...(phase === "RANKING" && { ranking }),
      };
    },
    get ranking() {
      return findPhase() ? undefined : ranking;
    },
    advance(newNow) {
      now = newNow;
      if (findPhase()?.phase !== "PLAYING") return;
      room ??= new Room({
        // Bots just stand there, so nobody controls their pawns.
        playerIds: contestants.map(
          ({ figure, playerId }) => playerId ?? `bot-${figure}`,
        ),
        pawns: createPlaygroundPawns(contestants.length),
        move: moveOnPlayground,
        now,
      });
      room.advance(now);
    },
    // Nothing to do, because absent players just stand there as well.
    assign() {},
  };
};

function drawRanking(figures: readonly number[], random: Random): Ranking {
  const shuffled = figures
    .map((figure) => ({ figure, lot: random() }))
    .sort((a, b) => a.lot - b.lot);
  const ranking: number[][] = [];
  for (const { figure } of shuffled) {
    const last = ranking.at(-1);
    // Now and then two are equal, because that will happen in real games, too.
    if (last && random() < 0.1) last.push(figure);
    else ranking.push([figure]);
  }
  return ranking;
}
