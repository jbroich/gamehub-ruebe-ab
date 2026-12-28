import type { Obstacle } from "../../shared/movement.ts";

interface Place {
  x: number;
  z: number;
}

/** In meters. Two of these fit into the narrowest gap for a body. */
const cellSize = 0.4;
/** So much air a bot leaves between its center and everything else. */
const margin = 0.58;
const diagonal = Math.SQRT2;

/**
 * Knows the way around obstacles that stay where they are. Bots ask it in every
 * step, so it works out all ways to a goal at once and remembers them.
 */
export class WayFinder {
  readonly #halfWidth: number;
  readonly #halfDepth: number;
  readonly #columns: number;
  readonly #rows: number;
  readonly #isBlocked: readonly boolean[];
  readonly #known = new Map<string, readonly number[]>();

  constructor(
    { halfWidth, halfDepth }: { halfWidth: number; halfDepth: number },
    obstacles: readonly Obstacle[],
  ) {
    this.#halfWidth = halfWidth;
    this.#halfDepth = halfDepth;
    this.#columns = Math.ceil((2 * halfWidth) / cellSize);
    this.#rows = Math.ceil((2 * halfDepth) / cellSize);
    this.#isBlocked = Array.from(
      { length: this.#columns * this.#rows },
      (_, cell) => {
        const { x, z } = this.#placeOf(cell);
        const isAtWall =
          Math.abs(x) > halfWidth - 0.5 || Math.abs(z) > halfDepth - 0.5;
        const isInside = obstacles.some(
          (one) =>
            Math.abs(x - one.x) < one.halfWidth + margin &&
            Math.abs(z - one.z) < one.halfDepth + margin,
        );
        return isAtWall || isInside;
      },
    );
  }

  /** In which direction to walk, with a length of 1. Undefined at the goal. */
  directionTo(goal: Place, from: Place): Place | undefined {
    const here = this.#cellAt(from);
    if (here === this.#cellAt(goal)) return undefined;
    const distances = this.#distancesTo(goal);
    const [next] = this.#neighborsOf(here)
      .map(({ cell, length }) => ({
        cell,
        distance: (distances[cell] ?? Infinity) + length,
      }))
      .toSorted((one, other) => one.distance - other.distance);
    if (!next || next.distance === Infinity) return undefined;
    const place = this.#placeOf(next.cell);
    const [x, z] = [place.x - from.x, place.z - from.z];
    const length = Math.hypot(x, z);
    return length > 0 ? { x: x / length, z: z / length } : undefined;
  }

  /** How far it is around everything, in meters. */
  distanceTo(goal: Place, from: Place): number {
    const cells = this.#distancesTo(goal)[this.#cellAt(from)] ?? Infinity;
    return cells * cellSize;
  }

  #distancesTo(goal: Place): readonly number[] {
    const target = this.#cellAt(goal);
    const key = String(target);
    const known = this.#known.get(key);
    if (known) return known;
    const distances = this.#isBlocked.map(() => Infinity);
    distances[target] = 0;
    // The hall is so small that looking at some cells twice costs nothing.
    let edge = [target];
    while (edge.length > 0) {
      const next = new Set<number>();
      for (const cell of edge) {
        for (const { cell: other, length } of this.#neighborsOf(cell)) {
          const distance = (distances[cell] ?? 0) + length;
          if (distance >= (distances[other] ?? Infinity)) continue;
          distances[other] = distance;
          // Whoever stands in a blocked cell may leave it, but nobody goes in.
          if (!this.#isBlocked[other]) next.add(other);
        }
      }
      edge = [...next];
    }
    this.#known.set(key, distances);
    return distances;
  }

  #neighborsOf(cell: number): { cell: number; length: number }[] {
    const column = cell % this.#columns;
    const row = Math.floor(cell / this.#columns);
    const neighbors: { cell: number; length: number }[] = [];
    for (let down = -1; down <= 1; down++) {
      for (let right = -1; right <= 1; right++) {
        const [nextColumn, nextRow] = [column + right, row + down];
        const isInside =
          nextColumn >= 0 &&
          nextColumn < this.#columns &&
          nextRow >= 0 &&
          nextRow < this.#rows;
        if (!isInside || (right === 0 && down === 0)) continue;
        // Nobody squeezes past the corner of a crate.
        const isCuttingCorner =
          right !== 0 &&
          down !== 0 &&
          !this.#isBlocked[cell] &&
          (this.#isBlocked[row * this.#columns + nextColumn] ||
            this.#isBlocked[nextRow * this.#columns + column]);
        if (isCuttingCorner) continue;
        neighbors.push({
          cell: nextRow * this.#columns + nextColumn,
          length: right !== 0 && down !== 0 ? diagonal : 1,
        });
      }
    }
    return neighbors;
  }

  #cellAt({ x, z }: Place): number {
    const column = Math.floor((x + this.#halfWidth) / cellSize);
    const row = Math.floor((z + this.#halfDepth) / cellSize);
    const within = (value: number, count: number) =>
      Math.min(count - 1, Math.max(0, value));
    return (
      within(row, this.#rows) * this.#columns + within(column, this.#columns)
    );
  }

  #placeOf(cell: number): Place {
    const column = cell % this.#columns;
    const row = Math.floor(cell / this.#columns);
    return {
      x: (column + 0.5) * cellSize - this.#halfWidth,
      z: (row + 0.5) * cellSize - this.#halfDepth,
    };
  }
}
