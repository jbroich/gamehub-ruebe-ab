import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  ownFigure,
  PracticeServer,
  type PracticeView,
} from "../solo/practice-server.ts";
import { minigames as looks } from "../src/client/minigames/list.ts";
import { minigames } from "../src/server/minigames/list.ts";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "performance"] });
});
afterEach(() => {
  vi.useRealTimers();
});

test.each(minigames.map((game) => [game.id, game] as const))(
  "%s can be practiced, one round after the other",
  (id, game) => {
    expect(looks[id]).toBeDefined();
    const shown: PracticeView[] = [];
    const figureCount = game.kind === "DUEL" ? 2 : 4;
    const server = new PracticeServer(game, figureCount, (view) =>
      shown.push(view),
    );
    vi.advanceTimersByTime(100);
    server.send({ type: "READY" });
    vi.advanceTimersByTime(1000);
    expect(shown.at(-1)?.view.phase).toBe("COUNTDOWN");
    for (let second = 0; second < 180; second++) {
      vi.advanceTimersByTime(1000);
      if (shown.at(-1)?.view.phase === "EXPLAINING") break;
    }
    server.stop();
    const phases = new Set(shown.map(({ view }) => view.phase));
    expect(phases).toContain("RANKING");
    // After the ranking, the next round begins on its own.
    expect(shown.at(-1)?.view.phase).toBe("EXPLAINING");
    expect(shown.at(-1)?.view.figures).toContain(ownFigure);
  },
);
