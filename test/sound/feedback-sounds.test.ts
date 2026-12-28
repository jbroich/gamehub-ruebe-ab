import { expect, test } from "vitest";
import type { Feedback } from "../../src/client/minigames/frame/feedback.ts";
import type { Happening } from "../../src/client/minigames/minigame.ts";
import { FeedbackListener } from "../../src/client/sound/feedback-sounds.ts";
import { FakeSpeaker } from "./fake-audio.ts";

function listen(own = 1) {
  const speaker = new FakeSpeaker();
  const listener = new FeedbackListener({
    speaker,
    own,
    findPan: (position) => position / 10,
  });
  return {
    speaker,
    hear(now: number, news: Partial<Feedback>) {
      const nothing = { happenings: [], ownHits: new Set(), changes: [] };
      listener.hear({ ...nothing, ...news, now } as unknown as Feedback);
    },
  };
}

const pointsOf = (position: number, isOwn: boolean) => ({
  side: position,
  position,
  isOwn,
  difference: 1,
  isGain: true,
});

test("the own points are louder than those of the others", () => {
  const { speaker, hear } = listen();
  hear(0, { changes: [pointsOf(1, true)] });
  hear(1000, { changes: [pointsOf(3, false)] });
  const [own, other] = speaker.played;
  expect(own?.options.volume ?? 1).toBe(1);
  expect(other?.options).toEqual({ volume: 0.32, pan: 0.3 });
});

test("six people at once are not six noises", () => {
  const { speaker, hear } = listen();
  const changes = [0, 1, 2, 3, 4, 5].map((one) => pointsOf(one, one === 1));
  hear(0, { changes });
  expect(speaker.played).toHaveLength(2);
});

test("a good run gets higher, until somebody has to breathe", () => {
  const { speaker, hear } = listen();
  for (const now of [0, 500, 1000, 5000]) {
    hear(now, { changes: [pointsOf(1, true)] });
  }
  const [first = 0, second = 0, third = 0, last] = speaker.played.map(
    ({ options }) => options.pitch,
  );
  expect(second).toBeGreaterThan(first);
  expect(third).toBeGreaterThan(second);
  expect(last).toBe(first);
});

test("whoever lands a hit hears it as loudly as whoever takes it", () => {
  const { speaker, hear } = listen();
  const hit: Happening = { kind: "HIT", position: 2 };
  hear(0, { happenings: [hit], ownHits: new Set([hit]) });
  hear(1000, { happenings: [{ kind: "HIT", position: 1 }] });
  hear(2000, { happenings: [hit] });
  const volumes = speaker.played.map(({ options }) => options.volume ?? 1);
  expect(volumes).toEqual([1, 1, 0.32]);
});
