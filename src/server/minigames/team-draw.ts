import { drawFrom, type Random } from "../../shared/random.ts";
import { countSmallerTeam } from "../../shared/minigames/teams.ts";
import type { MinigameKind } from "./minigame.ts";

/** A place in the smaller team weighs more than having the same partner again. */
const turnWeight = 100;

/**
 * Decides who plays with whom, for one session. Everybody gets into the smaller
 * team before anybody does so twice, and partners change as often as possible.
 */
export class TeamDraw {
  /** How often a figure was in the smaller team. */
  readonly #turns = new Map<number, number>();
  /** How often two figures were on the same side. */
  readonly #partners = new Map<string, number>();

  /**
   * Returns the figures in the order of their pawns: one team, then the other.
   * @param leader Has to be in the smaller team, whether it is their turn or not.
   */
  arrange(
    figures: readonly number[],
    kind: MinigameKind,
    random: Random,
    leader?: number,
  ): readonly number[] {
    if (kind !== "EVEN_TEAMS" && kind !== "UNEVEN_TEAMS") return figures;
    const isEven = kind === "EVEN_TEAMS";
    const size = isEven ? figures.length / 2 : countSmallerTeam(figures.length);
    const groups = listGroups(figures, size).filter(
      (first) => isEven || leader === undefined || first.includes(leader),
    );
    const splits = groups.map((first) => {
      const second = figures.filter((figure) => !first.includes(figure));
      const pairs = [first, second].flatMap((team) => listGroups(team, 2));
      return { first, second, pairs };
    });
    const costs = splits.map(({ first, pairs }) => {
      const repeated = sum(pairs.map((pair) => this.#countRounds(pair)));
      // In even teams, it makes no difference which side somebody is on.
      if (isEven) return repeated;
      const turns = sum(first.map((figure) => this.#turns.get(figure) ?? 0));
      return turns * turnWeight + repeated;
    });
    const lowest = Math.min(...costs);
    const split = drawFrom(
      random,
      splits.filter((_, index) => costs[index] === lowest),
    );
    for (const pair of split.pairs) {
      this.#partners.set(pair.join(), this.#countRounds(pair) + 1);
    }
    for (const figure of isEven ? [] : split.first) {
      this.#turns.set(figure, (this.#turns.get(figure) ?? 0) + 1);
    }
    return [...split.first, ...split.second];
  }

  #countRounds(pair: readonly number[]): number {
    return this.#partners.get(pair.join()) ?? 0;
  }
}

/** Every way to pick so many of them. Each group keeps their order. */
function listGroups(figures: readonly number[], size: number): number[][] {
  if (size === 0) return [[]];
  return figures.flatMap((figure, index) =>
    listGroups(figures.slice(index + 1), size - 1).map((rest) => [
      figure,
      ...rest,
    ]),
  );
}

function sum(numbers: readonly number[]): number {
  return numbers.reduce((total, number) => total + number, 0);
}
