import { fileURLToPath } from "node:url";
import {
  test as base,
  expect,
  type LaunchOptions,
  type Page,
} from "@playwright/test";
import { createServer } from "vite";
import type { Action } from "../src/client/scene/figures/animation.ts";
import { softwareRendering } from "./scene/browser.ts";
import { examples } from "./scene/examples/list.ts";
import type { Stay } from "./scene/feet.ts";
import type { FinaleRequest } from "./scene/finale.ts";

/** These tests need neither the server nor the hub, only Vite. */
const test = base.extend<
  object,
  { launchOptions: LaunchOptions; address: string }
>({
  launchOptions: [
    async ({ launchOptions }, use) => {
      const args = [...(launchOptions.args ?? []), ...softwareRendering];
      await use({ ...launchOptions, args });
    },
    { scope: "worker" },
  ],
  address: [
    // Playwright reads from this pattern which fixtures are needed: none.
    async ({}, use) => {
      const server = await createServer({
        configFile: false,
        root: fileURLToPath(new URL("scene/", import.meta.url)),
        // Whoever changes a file during the tests must not reload their pages.
        server: { port: 0, fs: { allow: ["../.."] }, watch: null },
        logLevel: "error",
      });
      await server.listen();
      await use(server.resolvedUrls?.local[0] ?? "");
      await server.close();
    },
    { scope: "worker" },
  ],
});

// Like in `scene.spec.ts`: the computers of the pipeline differ a lot in speed.
test.describe.configure({ retries: process.env["CI"] ? 1 : 0 });

/** Whoever does this has no ground below the boots, and needs none. */
const withoutGround: readonly Action[] = ["RIDE", "DRIVE", "ROW", "PADDLE"];
/** What else some games do with good reason. */
const exceptions: Readonly<Record<string, readonly Action[]>> = {
  // Whoever was hit by a piano lies on the back, with the boots in the air.
  "bulky-waste": ["SHOCK"],
  // Knarz is wider than the seat on the cleaver.
  cleaver: ["CHEER"],
  // Whoever is in the vinegar sulks right there.
  "pickle-jar": ["SULK"],
  // The gunner lies on what is left of the wall.
  "potato-cannon": ["FALL"],
};
/** Whoever cheers hops, but not most of the time. */
const largestShare = 0.5;
/** A single moment may be the middle of a movement. */
const fewestSamples = 3;

async function measure(
  page: Page,
  address: string,
  query: string,
): Promise<Stay[]> {
  await page.goto(`${address}feet.html?${query}`);
  await page.waitForFunction(() => "feet" in window);
  return page.evaluate(() => window.feet.measure());
}

for (const game of Object.keys(examples)) {
  test(`nobody who stands hangs in the air in ${game}`, async ({
    page,
    address,
  }) => {
    const stays = [
      ...(await measure(page, address, `game=${game}`)),
      ...(await measure(page, address, `game=${game}&wild`)),
    ];
    expect(stays.length).toBeGreaterThan(0);
    const ignored = [...withoutGround, ...(exceptions[game] ?? [])];
    const floating = stays.filter(
      (stay) =>
        !ignored.includes(stay.action) &&
        stay.samples >= fewestSamples &&
        stay.floating / stay.samples > largestShare,
    );
    expect(floating).toEqual([]);
  });
}

const gang = [0, 1, 2, 3, 4, 5];
/** In meters. Soles bend, so nobody lies on the ground like a ruler. */
const largestGap = 0.05;

for (const [name, request] of Object.entries<Omit<FinaleRequest, "total">>({
  // Everybody is on top once, and once on every other place.
  ...Object.fromEntries(
    gang.map((winner) => [
      `for winner ${winner}`,
      {
        characters: gang,
        groups: gang.map((_, rank) => [(winner + rank) % gang.length]),
      },
    ]),
  ),
  "with a team on top": {
    characters: gang,
    groups: [
      [0, 1, 2, 3],
      [4, 5],
    ],
  },
  "without a winner": { characters: gang, groups: [gang] },
  "in calm pictures": {
    characters: gang,
    groups: gang.map((position) => [position]),
    isCalm: true,
  },
})) {
  test(`nobody hangs in the air on the last stage ${name}`, async ({
    page,
    address,
  }) => {
    await page.goto(`${address}finale.html`);
    await page.waitForFunction(() => "finale" in window);
    const gaps = await page.evaluate(
      (wanted) => window.finale.measureFeet(wanted),
      { ...request, total: 6.8 },
    );
    expect(gaps.length).toBeGreaterThan(100);
    const faults = gaps.filter(({ gap }) => Math.abs(gap) > largestGap);
    // Now and then, a tomato or a splinter flies by right below a sole.
    const floating = faults.filter(
      ({ name }) =>
        faults.filter((other) => other.name === name).length >= fewestSamples,
    );
    expect(floating).toEqual([]);
  });
}
