import type { Ranking } from "../src/server/board.ts";
import type {
  Contest,
  Contestant,
  StartContest,
} from "../src/server/contest.ts";
import { Room } from "../src/server/room.ts";
import type { GameRequest } from "../src/shared/board.ts";
import type { ContestView } from "../src/shared/contest.ts";
import { createPlaygroundPawns, moveOnPlayground } from "./playground.ts";

/** Everyone runs around until the test ends it. */
class TestContest implements Contest {
  readonly request: GameRequest;
  /** Who controlled the figures at the beginning. */
  readonly contestants: readonly Contestant[];
  /** Every change since then, in this order. */
  readonly assignments: Contestant[] = [];
  readonly room: Room;
  readonly view: ContestView;
  ranking: Ranking | undefined;

  constructor(options: Parameters<StartContest>[0]) {
    const { request, contestants, now } = options;
    this.request = request;
    this.contestants = contestants;
    this.room = new Room({
      playerIds: contestants.map(
        ({ figure, playerId }) => playerId ?? `bot-${figure}`,
      ),
      pawns: createPlaygroundPawns(contestants.length),
      move: moveOnPlayground,
      now,
    });
    this.view = {
      game: "test",
      phase: "PLAYING",
      remainingMs: 60_000,
      countdownSteps: 0,
      figures: request.figures,
    };
  }

  advance(now: number): void {
    this.room.advance(now);
  }

  assign(contestant: Contestant): void {
    this.assignments.push(contestant);
  }

  /** By default, whoever has the lowest number wins. */
  end(ranking: Ranking = this.request.figures.map((figure) => [figure])): void {
    this.ranking = ranking;
  }
}

/** Contests of these kinds go on until the test ends them, others end at once. */
export function createContests(...endless: GameRequest["kind"][]) {
  const contests: TestContest[] = [];
  const startContest: StartContest = (options) => {
    const contest = new TestContest(options);
    if (!endless.includes(options.request.kind)) contest.end();
    contests.push(contest);
    return contest;
  };
  return { contests, startContest };
}
