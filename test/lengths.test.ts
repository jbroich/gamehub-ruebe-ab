import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

/** Everything outside of the minigames, which have a size of their own. */
const styles = [
  "style.css",
  "hud.css",
  "sound.css",
  "host/host.css",
  "ending/final-page.css",
  "ending/last-round.css",
];

// In full screen, the owner could hardly read who has how much: all lengths had
// a fixed number of pixels, however large the window was.
test.each(styles)("everything in %s grows with the window", (file) => {
  const url = new URL(`../src/client/${file}`, import.meta.url);
  const lines = readFileSync(url, "utf8")
    .split("\n")
    .filter((line) => !line.includes("@media"));
  const fixed = lines.filter((line) =>
    [...line.matchAll(/([\d.]+)px/g)].some(([, length]) => Number(length) > 1),
  );
  expect(fixed).toEqual([]);
});
