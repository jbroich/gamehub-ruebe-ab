import { expect, test } from "vitest";
import { QualityControl } from "../../src/client/scene/quality.ts";

/** Lets frames pass until the speed was measured. */
function measure(quality: QualityControl, frameMs: number): number {
  for (let frame = 0; frame < 1000; frame++) {
    const framesPerSecond = quality.addFrame(frameMs);
    if (framesPerSecond !== undefined) return framesPerSecond;
  }
  throw new Error("The speed was never measured");
}

function createQuality(stageHeight = 1080, pixelRatio = 1): QualityControl {
  const quality = new QualityControl();
  quality.fit(stageHeight, pixelRatio);
  return quality;
}

test("a fast computer keeps every pixel", () => {
  const quality = createQuality();
  expect(quality.height).toBe(1728);
  for (let round = 0; round < 20; round++) {
    expect(measure(quality, 1000 / 60)).toBeCloseTo(60);
  }
  expect(quality.height).toBe(1728);
});

test("a slow computer gets fewer pixels step by step, but never too few", () => {
  const quality = createQuality();
  measure(quality, 25);
  expect(quality.height).toBe(Math.round(1728 * 0.84));
  expect(quality.isLeast).toBe(false);
  for (let round = 0; round < 20; round++) measure(quality, 25);
  expect(quality.height).toBe(720);
  expect(quality.isLeast).toBe(true);
});

test("the next scene begins about where the one before ended", () => {
  const first = createQuality();
  expect(first.usualHeight).toBeUndefined();
  for (let round = 0; round < 3; round++) measure(first, 25);
  const second = new QualityControl(first.usualHeight);
  second.fit(1080, 1);
  // One step higher, in case it is less work.
  expect(second.height).toBe(Math.round(1728 * 0.84 * 0.84));
  measure(second, 25);
  expect(second.height).toBe(first.height);
  // A window that changes its size must not begin from there again.
  second.fit(1080, 1);
  expect(second.height).toBe(first.height);
});

test("a very slow computer does not have to go through all steps", () => {
  const quality = createQuality();
  measure(quality, 200);
  expect(quality.height).toBe(720);
});

test("single hiccups and breaks cost nothing", () => {
  const quality = createQuality();
  for (let frame = 0; frame < 500; frame++) {
    quality.addFrame(frame % 50 ? 16 : 300);
    if (frame % 100 === 0) quality.addFrame(60_000);
  }
  expect(quality.height).toBe(1728);
});

test("the slow first frames do not count", () => {
  const quality = createQuality();
  for (let frame = 0; frame < 3; frame++) quality.addFrame(900);
  expect(measure(quality, 1000 / 60)).toBeCloseTo(60);
  expect(quality.height).toBe(1728);
});

test("the height stays within limits, whatever the stage is like", () => {
  expect(createQuality(200).height).toBe(540);
  expect(createQuality(1440, 2).height).toBe(2160);
  const small = createQuality(400);
  for (let round = 0; round < 20; round++) measure(small, 25);
  expect(small.height).toBe(640);
});

test("a computer that was too slow stays careful after a change of size", () => {
  const quality = createQuality(540);
  measure(quality, 25);
  const share = quality.height / 864;
  quality.fit(1080, 1);
  expect(quality.height).toBe(Math.round(1728 * share));
});

test("without a graphics card, the least is used from the start", () => {
  const quality = createQuality();
  quality.useLeast();
  expect(quality.height).toBe(720);
});
