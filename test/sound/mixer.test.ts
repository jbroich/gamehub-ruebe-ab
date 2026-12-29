import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { SoundDesign } from "../../src/client/sound/design.ts";
import { Mixer, type Volumes } from "../../src/client/sound/mixer.ts";
import { Library } from "../../src/client/sound/library.ts";
import { FakeAudioContext, recordSilence } from "./fake-audio.ts";

const createDesign = (changes: Partial<SoundDesign> = {}): SoundDesign => ({
  name: "test",
  seconds: 1,
  level: "ACTION",
  build() {},
  ...changes,
});
const knock = createDesign();
const alarm = createDesign({ name: "alarm", isImportant: true });
const motor = createDesign({ name: "motor", isLoop: true });
const loud: Volumes = { music: 1, effects: 1, isMuted: false };

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

/** Lets recordings and promises finish. */
const settle = () => vi.advanceTimersByTimeAsync(0);

async function open({ volumes = loud, isAwake = true } = {}) {
  const context = new FakeAudioContext();
  const createContext = vi.fn(() => context.toContext());
  let now = 0;
  const mixer = new Mixer({
    createContext,
    volumes,
    now: () => now,
    record: recordSilence,
  });
  if (isAwake) {
    mixer.wake();
    mixer.prepare([knock, alarm, motor]);
    await settle();
    context.pass(0.1);
  }
  const pass = async (seconds: number) => {
    now += seconds * 1000;
    context.pass(seconds);
    await vi.advanceTimersByTimeAsync(seconds * 1000);
  };
  return { mixer, context, createContext, pass };
}

describe("the first sound", () => {
  test("needs the player to press something", async () => {
    const { mixer, context, createContext } = await open({ isAwake: false });
    mixer.prepare([knock]);
    mixer.play(knock);
    mixer.keep(motor);
    await settle();
    expect(createContext).not.toHaveBeenCalled();
    mixer.wake();
    mixer.play(knock);
    await settle();
    expect(context.sources).toHaveLength(1);
  });

  test("is left out if it took too long to get ready", async () => {
    const { mixer, context, pass } = await open({ isAwake: false });
    mixer.wake();
    mixer.play(knock);
    const isTooLate = pass(1);
    await isTooLate;
    await settle();
    expect(context.sources).toHaveLength(0);
  });

  test("never comes where there is no sound, and nothing breaks", async () => {
    const createContext = vi.fn(() => undefined);
    const mixer = new Mixer({ createContext, volumes: loud, now: () => 0 });
    mixer.wake();
    mixer.wake();
    mixer.prepare([knock]);
    mixer.play(knock);
    mixer.keep(motor);
    mixer.setVolumes(loud);
    mixer.setHidden(true);
    mixer.requestMusic({})();
    expect(createContext).toHaveBeenCalledOnce();
  });

  test("a browser that throws counts as one without sound", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const mixer = new Mixer({
      createContext: () => {
        throw new Error("No device");
      },
      volumes: loud,
      now: () => 0,
    });
    expect(() => mixer.wake()).not.toThrow();
    expect(() => mixer.play(knock)).not.toThrow();
  });
});

describe("silence", () => {
  test("when muted, nothing plays until the player wants it again", async () => {
    const { mixer, context, pass } = await open();
    mixer.setVolumes({ ...loud, isMuted: true });
    mixer.play(knock);
    expect(context.sources).toHaveLength(0);
    await pass(1);
    expect(context.state).toBe("suspended");
    mixer.setVolumes(loud);
    await settle();
    expect(context.state).toBe("running");
    mixer.play(knock);
    expect(context.sources).toHaveLength(1);
  });

  test("whoever muted it the last time does not hear a single tone", async () => {
    const isMuted = true;
    const { mixer, context, pass } = await open({
      volumes: { ...loud, isMuted },
    });
    await pass(1);
    expect(context.state).toBe("suspended");
    mixer.play(knock);
    await pass(1);
    expect(context.sources).toHaveLength(0);
  });

  test("a hidden page sleeps and goes on afterwards", async () => {
    const { mixer, context, pass } = await open();
    mixer.play(knock);
    mixer.setHidden(true);
    await pass(1);
    expect(context.state).toBe("suspended");
    // Pressing something in another window does not wake it, either.
    mixer.wake();
    await pass(1);
    expect(context.state).toBe("suspended");
    mixer.setHidden(false);
    await settle();
    expect(context.state).toBe("running");
  });

  test("whoever comes back at once is not put to sleep later", async () => {
    const { mixer, context, pass } = await open();
    mixer.setHidden(true);
    mixer.setHidden(false);
    await pass(1);
    expect(context.state).toBe("running");
  });

  test("effects and music have a volume of their own", async () => {
    const { mixer, context, pass } = await open();
    mixer.play(knock);
    const [source] = context.sources;
    if (!source) throw new Error("Nothing was played");
    expect(context.volumeOf(source)).toBeGreaterThan(0.5);
    mixer.setVolumes({ music: 1, effects: 0, isMuted: false });
    await pass(0.5);
    expect(context.volumeOf(source)).toBeCloseTo(0);
  });
});

describe("a loop", () => {
  test("sounds as long as it is kept, and then ends by itself", async () => {
    const { mixer, context, pass } = await open();
    const nodeCount = context.nodeCount;
    for (let frame = 0; frame < 300; frame++) {
      mixer.keep(motor, { volume: 0.5, pitch: 1 + frame / 300 });
      await pass(1 / 60);
    }
    expect(context.sources).toHaveLength(1);
    const [source] = context.sources;
    if (!source) throw new Error("Nothing was played");
    expect(source.playbackRate.value).toBeGreaterThan(1.8);
    expect(context.volumeOf(source)).toBeGreaterThan(0.3);
    await pass(0.5);
    expect(context.volumeOf(source)).toBeLessThan(0.05);
    await pass(0.5);
    expect(context.sources).toHaveLength(0);
    expect(context.nodeCount).toBe(nodeCount);
  });

  test("can sound several times at once", async () => {
    const { mixer, context } = await open();
    mixer.keep(motor, { voice: 0 });
    mixer.keep(motor, { voice: 1 });
    mixer.keep(motor, { voice: 1 });
    expect(context.sources).toHaveLength(2);
  });
});

test("a crowd of sounds has a limit, but signals always get through", async () => {
  const { mixer } = await open();
  const signal = createDesign({ name: "signal", level: "SIGNAL" });
  mixer.prepare([signal]);
  await settle();
  for (let count = 0; count < 200; count++) mixer.play(knock);
  const crowd = mixer.voiceCount;
  expect(crowd).toBeLessThan(60);
  mixer.play(signal);
  expect(mixer.voiceCount).toBe(crowd + 1);
});

test("nothing is left of a sound that is over", async () => {
  const { mixer, context, pass } = await open();
  const nodeCount = context.nodeCount;
  for (let count = 0; count < 2000; count++) {
    mixer.play(knock, { pan: 0.3, volume: 0.5 });
    mixer.play(alarm);
    await pass(0.2);
  }
  await pass(5);
  expect(mixer.voiceCount).toBe(0);
  expect(context.nodeCount).toBe(nodeCount);
});

test("versions of the same sound take turns", async () => {
  const context = new FakeAudioContext().toContext();
  const library = new Library(context, async () =>
    [100, 200, 300].map((length) => new Float32Array(length)),
  );
  expect(library.find(knock)).toBeUndefined();
  await library.load(knock);
  const played = Array.from({ length: 4 }, () => library.find(knock));
  expect(new Set(played).size).toBe(3);
  expect(played[3]).toBe(played[0]);
});
