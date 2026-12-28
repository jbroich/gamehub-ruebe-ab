import { existsSync } from "node:fs";
import { expect, test } from "vitest";
import { examples } from "../e2e/scene/examples/list.ts";
import { minigames } from "../src/server/minigames/list.ts";

test.each(minigames.map(({ id }) => id))(
  "%s has a moment and a picture to compare it with",
  (id) => {
    expect(examples[id]).toBeDefined();
    // The comparison itself takes a browser and minutes, see `scene.spec.ts`.
    const picture = new URL(`../e2e/scene/${id}.webp`, import.meta.url);
    expect(existsSync(picture)).toBe(true);
  },
);
