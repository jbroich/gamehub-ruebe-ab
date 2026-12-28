import type { GameRequest } from "../../shared/board.ts";
import { drawFrom, type Random } from "../../shared/random.ts";
import type { Contestant, StartContest } from "../contest.ts";
import { MinigameContest } from "./frame.ts";
import { minigames } from "./list.ts";
import type { BotStrength, Minigame, MinigameKind } from "./minigame.ts";
import { TeamDraw } from "./team-draw.ts";

/** What everybody plays together at the end of a round. */
const roundKinds: readonly MinigameKind[] = [
  "EVERYONE",
  "EVEN_TEAMS",
  "UNEVEN_TEAMS",
];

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
  const teams = new TeamDraw();

  function drawGame(request: GameRequest, random: Random): Minigame {
    const suitable = drawKind(request, random);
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

  /** Returns all games of the drawn kind that work with so many figures. */
  function drawKind(
    { kind, figures }: GameRequest,
    random: Random,
  ): readonly Minigame[] {
    const findKind = (wanted: MinigameKind) =>
      games.filter(
        (game) =>
          game.kind === wanted && game.figureCounts.includes(figures.length),
      );
    if (kind === "DUEL") {
      const duels = findKind("DUEL");
      // Until there are duels, two figures play a game for everyone.
      return duels.length > 0 ? duels : findKind("EVERYONE");
    }
    const kinds = roundKinds.map(findKind);
    // A kind with a single game would bring it twice in a row otherwise.
    const latest = played.findLast((game) => roundKinds.includes(game.kind));
    const fresh = kinds.filter((ones) => ones.some((game) => game !== latest));
    // The more games a kind has, the more often it is drawn. That way, all games
    // are played about equally often.
    const lots = (fresh.length > 0 ? fresh : kinds).flatMap((ones) =>
      ones.map(() => ones),
    );
    return drawFrom(random, lots);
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
    const figures = teams.arrange(request.figures, game.kind, random);
    return new MinigameContest({
      game,
      contestants: figures.map((figure) => findContestant(contestants, figure)),
      strengthOf,
      isKnown: remember(game, contestants),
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
