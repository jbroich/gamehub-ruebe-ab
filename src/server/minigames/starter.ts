import type { GameRequest } from "../../shared/board.ts";
import { drawFrom, type Random } from "../../shared/random.ts";
import type { Contestant, StartContest } from "../contest.ts";
import { MinigameContest } from "./frame.ts";
import { minigames } from "./list.ts";
import type { BotStrength, Minigame, MinigameKind } from "./minigame.ts";
import { TeamDraw } from "./team-draw.ts";

/** What is played for which request. */
const wantedKinds: Readonly<
  Record<GameRequest["kind"], readonly MinigameKind[]>
> = {
  MINIGAME: ["EVERYONE"],
  STEW: ["EVEN_TEAMS", "UNEVEN_TEAMS"],
  DUEL: ["DUEL"],
};

/**
 * Returns the function that starts every minigame and duel of one session. It
 * remembers what was already played, so every session needs its own.
 */
export function createContestStarter({
  games = minigames,
  strengthOf = () => "AVERAGE",
}: {
  games?: readonly Minigame[];
  /** How well a bot plays a figure. */
  strengthOf?: (figure: number) => BotStrength;
} = {}): StartContest {
  const played: Minigame[] = [];
  const teams = new TeamDraw();

  function drawGame(request: GameRequest, random: Random): Minigame {
    const suitable = findSuitable(request);
    const countTurns = (game: Minigame) =>
      played.filter((other) => other === game).length;
    const fewestTurns = Math.min(...suitable.map(countTurns));
    const next = suitable.filter((game) => countTurns(game) === fewestTurns);
    // After everything had its turn, the last game must not begin again.
    const latest = played.findLast((game) => suitable.includes(game));
    const others = next.filter((game) => game !== latest);
    const game = drawFrom(random, others.length > 0 ? others : next);
    played.push(game);
    return game;
  }

  /** Returns all games of the wanted kinds that work with so many figures. */
  function findSuitable({ kind, figures }: GameRequest): readonly Minigame[] {
    const findKinds = (wanted: readonly MinigameKind[]) =>
      games.filter(
        (game) =>
          wanted.includes(game.kind) &&
          game.figureCounts.includes(figures.length),
      );
    const suitable = findKinds(wantedKinds[kind]);
    if (suitable.length > 0) return suitable;
    // Not every number of figures can be divided into teams, and whoever
    // practices has nothing but a single game, whatever its kind.
    return findKinds(["EVERYONE", ...wantedKinds.STEW]);
  }

  return ({ request, contestants, random, now }) => {
    const seenBefore = new Set(played);
    const game = drawGame(request, random);
    // If nobody may know who is in the smaller team, it does not count as a turn.
    const figures = game.hasSecretTeams
      ? request.figures
      : teams.arrange(request.figures, game.kind, random, request.leader);
    return new MinigameContest({
      game,
      contestants: figures.map((figure) => findContestant(contestants, figure)),
      strengthOf,
      isKnown: seenBefore.has(game),
      random,
      now,
    });
  };
}

function findContestant(
  contestants: readonly Contestant[],
  figure: number,
): Contestant {
  const contestant = contestants.find((one) => one.figure === figure);
  if (!contestant) throw new Error(`Figure ${figure} does not take part`);
  return contestant;
}
