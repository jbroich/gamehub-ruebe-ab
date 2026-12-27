import { expect, test } from "vitest";
import manifest from "../manifest.json" with { type: "json" };

test("the image carries the version of the manifest", () => {
  expect(manifest.image.split(":")[1]).toBe(manifest.version);
});
