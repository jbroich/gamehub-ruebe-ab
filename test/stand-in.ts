import type { Teams } from "../src/shared/board.ts";
import type { ContestPhase } from "../src/shared/contest.ts";
import { createPlaygroundPawns, moveOnPlayground } from "./playground.ts";
import type { Random } from "../src/shared/random.ts";
import type { Ranking } from "../src/server/board.ts";
import type { StartContest } from "../src/server/contest.ts";
import { Room } from "../src/server/room.ts";

const durations: { phase: ContestPhase; ms: number }[] = [
  { phase: "EXPLAINING", ms: 1500 },
  { phase: "COUNTDOWN", ms: 1500 },
  { phase: "PLAYING", ms: 4000 },
  { phase: "RANKING", ms: 3000 },
];
/** How long the whole contest takes. */
export const standInMs = durations.reduce((sum, { ms }) => sum + ms, 0);

/**
 * A contest that is over soon, for tests of everything around it: everyone runs
 * around on an empty plane, and the ranking is drawn by lot.
 */
export const startStandIn: StartContest = (options) => {
  const { contestants, random, now: startedAt } = options;
  const { figures, leader } = options.request;
  const teams = leader === undefined ? undefined : drawTeams(figures, leader);
  const ranking = teams
    ? [...teams].sort(() => random() - 0.5)
    : drawRanking(figures, random);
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
        countdownSteps: 0,
        figures,
        ...(phase === "RANKING" && { ranking }),
      };
    },
    hasTeams: teams !== undefined,
    teams,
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

/** Whoever stopped at the pot against everybody else. */
function drawTeams(figures: readonly number[], leader: number): Teams {
  return [[leader], figures.filter((figure) => figure !== leader)];
}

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
