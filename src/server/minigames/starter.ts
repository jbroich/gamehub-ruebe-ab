import type { GameRequest } from "../../shared/board.ts";
import { drawFrom, type Random } from "../../shared/random.ts";
import type { Contestant, StartContest } from "../contest.ts";
import { MinigameContest } from "./frame.ts";
import { minigames } from "./list.ts";
import type { BotStrength, Minigame, MinigameKind } from "./minigame.ts";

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
  /** Who took part in which game. */
  const players = new Map<Minigame, Set<string>>();

  function drawGame(request: GameRequest, random: Random): Minigame {
    const suitable = findSuitable(games, request);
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

  /** Whether nobody of them needs the time to read what it is about. */
  function remember(
    game: Minigame,
    contestants: readonly Contestant[],
  ): boolean {
    const known = players.get(game);
    const people = contestants.flatMap(({ playerId }) => playerId ?? []);
    players.set(game, new Set([...(known ?? []), ...people]));
    // Two bots know it anyway, but whoever watches them does not at first.
    return known !== undefined && people.every((person) => known.has(person));
  }

  return ({ request, contestants, random, now }) => {
    const game = drawGame(request, random);
    return new MinigameContest({
      game,
      contestants,
      strengthOf,
      isKnown: remember(game, contestants),
      random,
      now,
    });
  };
}

function findSuitable(
  games: readonly Minigame[],
  { kind, figures }: GameRequest,
): readonly Minigame[] {
  const findKind = (wanted: MinigameKind) =>
    games.filter(
      (game) =>
        game.kind === wanted && game.figureCounts.includes(figures.length),
    );
  if (kind === "MINIGAME") return findKind("EVERYONE");
  const duels = findKind("DUEL");
  // Until there are duels, two figures play a game for everyone.
  return duels.length > 0 ? duels : findKind("EVERYONE");
}
