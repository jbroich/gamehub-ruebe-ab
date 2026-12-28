import { describe, expect, test } from "vitest";
import type { Moment } from "../src/client/minigames/moment.ts";
import type { MinigameRound } from "../src/client/minigames/minigame.ts";
import { pipeBurst } from "../src/client/minigames/pipe-burst/pipe-burst.ts";
import {
  createPlumbers,
  type Network,
  pipeBurst as rules,
  readNetwork,
} from "../src/shared/minigames/pipe-burst.ts";
import { type Pawn, stepsPerSecond } from "../src/shared/movement.ts";
import { badConnection, createWanderers, World } from "./network.ts";

const details = { stops: [1, 2] };
const at = (seconds: number) => Math.round(seconds * stepsPerSecond);
const momentAt = (seconds: number, changes: Partial<Moment> = {}): Moment => ({
  phase: "PLAYING",
  startsIn: 0,
  step: at(seconds),
  seenStep: at(seconds),
  pawns: createPlumbers(4),
  winners: [],
  ...changes,
});
/** Changes the marks of one pawn. */
function mark(position: number, marks: number[]): Pawn[] {
  return createPlumbers(4).map((pawn, other) =>
    other === position
      ? { ...pawn, ride: { gauges: pawn.ride?.gauges ?? [], marks } }
      : pawn,
  );
}

describe("what the page says", () => {
  const game = pipeBurst.start(details, 4);

  test("both teams know their side", () => {
    expect(game.teams?.map(({ positions }) => positions)).toEqual([
      [0, 1],
      [2, 3],
    ]);
    const [first, second] = game.teams ?? [];
    expect(first?.task).toContain("links");
    expect(second?.task).toContain("rechts");
  });

  test("tells the time and how full the tanks are", () => {
    const [first, ...others] = createPlumbers(4);
    const gauges = [0, 0, 0, 0, 0, 0, 41.6, 7.2];
    const pawns = [
      { ...(first as Pawn), ride: { gauges, marks: [4, 0, 0] } },
      ...others,
    ];
    expect(game.readMeter(momentAt(2, { pawns }))).toEqual({
      value: "0:40",
      caption: "Tanks 42 : 7",
    });
    expect(game.readMeter(momentAt(99)).value).toBe("0:00");
  });

  test("tells what everybody is doing", () => {
    const tell = (pawns: Pawn[]) =>
      game.describePawn(1, momentAt(5, { pawns }));
    expect(tell(createPlumbers(4))).toBe("unterwegs");
    expect(tell(mark(1, [4, 2, 0]))).toBe("schiebt");
    expect(tell(mark(1, [4, 2, 1]))).toBe("wird geduscht");
    const over = momentAt(rules.seconds, { phase: "RANKING", winners: [0, 1] });
    expect(game.describePawn(1, over)).toBe("gut gewässert");
    expect(game.describePawn(2, over)).toBe("verdurstet");
  });

  test("announces the next pipe while the spout travels", () => {
    const { startsAt, staySeconds, travelSeconds, stopCount } = rules;
    const tell = (seconds: number) => game.tellNews?.(momentAt(seconds), []);
    expect(tell(0.5)).toBe("");
    expect(tell(startsAt + 1)).toBe("");
    const travels = startsAt + staySeconds + 0.5;
    expect(tell(travels)).toBe("Das Wasser kommt gleich rechts.");
    // Already there, but the server has not told yet what comes afterwards.
    const turn = staySeconds + travelSeconds;
    expect(tell(startsAt + turn + 0.1)).toBe("");

    game.update({ stops: [1, 2, 0, 1, 0, 2, 1] });
    const lastBegins = startsAt + (stopCount - 1) * turn;
    expect(tell(lastBegins - 0.5)).toBe(
      "Das Wasser kommt gleich in der Mitte.",
    );
    expect(tell(lastBegins + 0.5)).toBe("Letztes Wasser. Jetzt zählt’s.");
    expect(tell(lastBegins + 3)).toBe("");
  });
});

describe("two pages that push the same pipe", () => {
  /** The largest change of a pipe from one frame to the next. */
  function watchPipes(guessInput: MinigameRound["guessInput"]): number {
    const { move } = pipeBurst.start({ stops: [1, 0, 2, 1, 2, 0, 1] }, 4);
    const world = new World({
      starts: createPlumbers(4),
      arena: { server: move, page: () => move },
      conditions: badConnection,
      guessInput,
      seed: 3,
      readInput: createWanderers(3, { shoveShare: 0.03 }),
    });
    world.run(2000);
    let largest = 0;
    const before = world.pages.map(() => undefined as Network | undefined);
    world.onFrame = (player) => {
      const network = readNetwork(world.shownBy(player));
      network.swings.forEach((swing, pipe) => {
        const last = before[player]?.swings[pipe] ?? swing;
        largest = Math.max(largest, Math.abs(swing - last));
      });
      before[player] = network;
    };
    world.run(30_000);
    return largest;
  }

  test("never see it jump, even over a bad connection", () => {
    const { guessInput } = pipeBurst.start(details, 4);
    expect(watchPipes(guessInput)).toBeLessThan(0.08);
    // Without a guess, it would.
    expect(watchPipes(undefined)).toBeGreaterThan(0.2);
  });
});
