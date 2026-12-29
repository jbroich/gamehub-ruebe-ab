import { expect, test } from "vitest";
import { findDurations } from "../src/server/minigames/frame.ts";
import { createContestStarter } from "../src/server/minigames/starter.ts";
import { startGame } from "./game.ts";

const { practiceMs } = findDurations("EVERYONE", {
  isKnown: false,
  hasPlayers: true,
});

test("whoever practices and never gets ready does not stop the others", async () => {
  const game = await startGame({ startContest: createContestStarter() });
  const mia = await game.join(1);
  const jonas = await game.join(2);
  const pages = [mia, jonas];
  await mia.sees({ canStart: true });
  mia.send({ type: "START" });
  await Promise.all(pages.map((page) => page.sees({ name: "PLAYING" })));
  const contestOf = () => mia.playing()?.contest;
  await game.playUntil(pages, () => contestOf() !== undefined);

  jonas.send({ type: "PRACTICE", isPracticing: true });
  await jonas.sync();
  mia.send({ type: "READY" });
  await mia.sync();
  await mia.sees({
    contest: { phase: "EXPLAINING", unready: [1], practicing: [1] },
  });
  // The page counts down from there, on its own.
  expect(contestOf()?.remainingMs).toBeGreaterThan(practiceMs - 5000);

  game.pass(practiceMs / 1000 - 6);
  await mia.sync();
  expect(contestOf()?.phase).toBe("EXPLAINING");
  // However often somebody begins again.
  for (const isPracticing of [false, true]) {
    jonas.send({ type: "PRACTICE", isPracticing });
    await jonas.sync();
  }
  game.pass(6);
  await jonas.sees({ contest: { phase: "COUNTDOWN" } });
  await mia.sees({ contest: { phase: "COUNTDOWN" } });
});
