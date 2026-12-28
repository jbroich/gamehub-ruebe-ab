/** Where somebody stands, and where they look. */
export interface StagePlace {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly heading: number;
}

/** One crate of the podium. */
export interface CratePlace {
  readonly x: number;
  /** Of its bottom. */
  readonly y: number;
  readonly z: number;
  readonly turn: number;
  /** Some are flat, for whoever does not deserve a real one. */
  readonly height: number;
}

export interface StagePlan {
  /** By the position of the pawns. */
  readonly places: readonly StagePlace[];
  readonly crates: readonly CratePlace[];
  /** Where the winner stands, or nobody in a draw. */
  readonly top: { readonly y: number; readonly halfWidth: number };
  readonly isDraw: boolean;
}

export const crateSize = { width: 1.16, height: 0.78, depth: 1.05 } as const;
/** Everybody has room for both elbows. */
const elbowRoom = 1.2;
/** What the second and the third stand on, compared to a whole crate. */
const steps = [1, 0.5];
/** Nobody stacks anything straight in this market. */
const turns = [0.13, -0.1, 0.07, -0.15, 0.1, -0.06, 0.16];

const turnOf = (index: number) => turns[index % turns.length] ?? 0;

/**
 * Decides who stands where. The winner is on top in the middle, everybody else
 * is next to it: the second and the third a bit higher, the others on the ground.
 * @param groups Positions from best to worst, equal ones share a group.
 */
export function planStage(groups: readonly (readonly number[])[]): StagePlan {
  const figureCount = groups.flat().length;
  const places: StagePlace[] = [];
  const crates: CratePlace[] = [];
  const { height } = crateSize;
  const add = (x: number, y: number, z = 0, size: number = height) => {
    const turn = turnOf(crates.length);
    crates.push({ x, y, z, turn, height: size });
  };
  const isDraw = groups.length < 2;
  const [winners = [], ...others] = groups;
  if (isDraw) {
    // Nobody is up there, so everybody has to share the front row.
    add(0, 0, -0.6);
    add(0.04, height, -0.6);
    winners.forEach((position, index) => {
      const x = (index - (figureCount - 1) / 2) * 1.12;
      places[position] = { x, y: 0, z: 1, heading: -x * 0.06 };
    });
    return { places, crates, top: { y: 2 * height, halfWidth: 0.5 }, isDraw };
  }

  const halfWidth = (winners.length * elbowRoom) / 2;
  winners.forEach((position, index) => {
    const x = (index + 0.5) * elbowRoom - halfWidth;
    add(x + 0.05 * (index % 2 ? 1 : -1), 0);
    add(x, height);
    places[position] = { x, y: 2 * height, z: 0.02, heading: -x * 0.08 };
  });

  const losers = others.flatMap((group, rank) =>
    group.map((position) => ({ position, rank })),
  );
  // In a team, nobody is second or third. And in a duel, nobody has to be.
  const hasSteps = losers.length > 1 && others.length > 1;
  losers.forEach(({ position, rank }, index) => {
    const side = index % 2 ? 1 : -1;
    const row = Math.floor(index / 2);
    const x = side * (halfWidth + 0.72 + row * 1.12);
    const size = (hasSteps ? (steps[rank] ?? 0) : 0) * height;
    const z = size > 0 ? 0.15 : 0.55 + row * 0.25;
    if (size > 0) add(x, 0, z, size);
    // They look at the audience, but cannot help looking up to the winner.
    places[position] = { x, y: size, z, heading: -side * 0.22 };
  });
  return { places, crates, top: { y: 2 * height, halfWidth }, isDraw };
}
