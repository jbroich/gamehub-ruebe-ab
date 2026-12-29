import { expect, test } from "vitest";
import { Match } from "../src/server/match.ts";
import { foreman } from "../src/server/minigames/foreman.ts";
import type { Minigame } from "../src/server/minigames/minigame.ts";
import { sewer } from "../src/server/minigames/sewer.ts";
import { shredder } from "../src/server/minigames/shredder.ts";
import { createContestStarter } from "../src/server/minigames/starter.ts";
import type { ContestView } from "../src/shared/contest.ts";
import { rules, type BoardEvent } from "../src/shared/board.ts";
import { countSmallerTeam } from "../src/shared/minigames/teams.ts";
import { createRandom } from "../src/shared/random.ts";

/** The games of the Track block, for everyone and with teams. */
const games = [shredder, sewer, foreman];
/** Takes the duels, so that they do not use up any of the others. */
const duel: Minigame = { ...shredder, id: "duel", kind: "DUEL" };
type Payout = Extract<BoardEvent, { type: "PAID_OUT" }>;

/** Every minigame of a session, and what everybody got for it. */
function playSession(figureCount: number, seed: number) {
  let now = 0;
  const match = new Match({
    playerIds: Array.from({ length: figureCount }, () => undefined),
    rounds: 12,
    random: createRandom(seed),
    startContest: createContestStarter({ games: [...games, duel] }),
    pace: 1,
    now,
  });
  const played: { last: ContestView; leader?: number; payouts: Payout[] }[] =
    [];
  let last: ContestView | undefined;
  let leader: number | undefined;
  while (!match.standings) {
    expect(now).toBeLessThan(3_600_000);
    match.advance((now += 200));
    const { contest, board } = match.viewFor(0);
    // Duels are games of their own, and not what this is about.
    if (contest && board.game && board.game.kind !== "DUEL") {
      last = contest;
      leader = board.game.leader;
    }
    const payouts = match
      .takeEvents()
      .filter((event) => event.type === "PAID_OUT");
    if (payouts.length === 0) continue;
    if (!last) throw new Error("Nobody played for that");
    played.push({ last, payouts, ...(leader !== undefined && { leader }) });
    last = undefined;
  }
  return played;
}

test.each([4, 6])(
  "rounds end without teams, and only a stew has them (%i)",
  { timeout: 60_000 },
  (figureCount) => {
    const { winner, loser } = rules.teamPayouts;
    const played = new Set<string>();
    let teamRounds = 0;
    for (const seed of [1, 2, 3]) {
      const all = playSession(figureCount, seed);
      const rounds = all.filter(({ leader }) => leader === undefined);
      expect(rounds).toHaveLength(12);
      rounds.forEach(({ last }, index) => {
        expect(last.game).not.toBe(foreman.id);
        expect(last.game).not.toBe(rounds[index - 1]?.last.game);
      });
      for (const { last, leader, payouts } of all) {
        const { game, figures, ranking = [] } = last;
        played.add(game);
        expect(payouts).toHaveLength(figureCount);
        const amountOf = (figure: number) =>
          payouts.find((payout) => payout.figure === figure)?.amount;
        if (leader === undefined) continue;
        expect(game).toBe(foreman.id);
        teamRounds++;
        const size = countSmallerTeam(figureCount);
        const smaller = figures.slice(0, size);
        // It is their own fault, after all.
        expect(smaller).toContain(leader);
        const [best = [], worst = []] = ranking;
        expect([best.length, worst.length]).toContain(size);
        expect(best.map(amountOf)).toEqual(best.map(() => winner));
        expect(worst.map(amountOf)).toEqual(worst.map(() => loser));
      }
    }
    expect(played).toEqual(new Set(games.map(({ id }) => id)));
    expect(teamRounds).toBeGreaterThan(5);
  },
);
