import { expect, test } from "vitest";
import {
  readVolumes,
  saveVolumes,
  usualVolumes,
} from "../../src/client/sound/settings.ts";

function createStore(content?: string) {
  let saved = content ?? null;
  return () => ({
    getItem: () => saved,
    setItem: (_: string, value: string) => {
      saved = value;
    },
  });
}

test("what the player chose is still there after a reload", () => {
  const findStore = createStore();
  const volumes = { music: 0.1, effects: 1, isMuted: true, isHostQuiet: true };
  saveVolumes(volumes, findStore);
  expect(readVolumes(findStore)).toEqual(volumes);
});

test.each(["", "null", "[]", "{", '{"music":2,"effects":"loud"}'])(
  "%s is as good as nothing",
  (content) => {
    expect(readVolumes(createStore(content))).toEqual(usualVolumes);
  },
);

test("a browser that forbids to remember anything changes nothing", () => {
  const refuse = () => {
    throw new Error("Not allowed");
  };
  expect(readVolumes(refuse)).toEqual(usualVolumes);
  expect(() => saveVolumes(usualVolumes, refuse)).not.toThrow();
});
