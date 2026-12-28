/**
 * Renders how everybody throws the dice, one sheet for each, to look at them:
 *
 *     node e2e/scene/render-throws.ts <folder> [who] [dice] [moments]
 *
 * `who` is a position in `gang`, `dice` are two or three numbers as in `6,2`, and the
 * moments are milliseconds since the throw began, as in `300,460,700`. Whoever
 * throws takes the first die after 2100 ms.
 * PLAYWRIGHT_CHROMIUM can name another browser than the one Playwright installs.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";
import type { Dice } from "../../src/shared/board.ts";
import { softwareRendering } from "./browser.ts";

const [folder, who, numbers = "6,2", times] = process.argv.slice(2);
if (!folder) throw new Error("Say where the pictures belong");
const read = (list: string) => list.split(",").map(Number);
const characters = who ? read(who) : [0, 1, 2, 3, 4, 5];
const [one = 6, two = 2, three] = read(numbers);
const dice: Dice = three ? [one, two, three] : [one, two];
const moments = read(
  times ?? "120,360,470,560,700,860,1000,1150,1700,2200,2350,2600",
);

const server = await createServer({
  configFile: false,
  root: fileURLToPath(new URL(".", import.meta.url)),
  server: { port: 0, fs: { allow: ["../.."] }, watch: null },
  logLevel: "error",
});
await server.listen();
const browser = await chromium.launch({
  args: softwareRendering,
  executablePath: process.env["PLAYWRIGHT_CHROMIUM"],
});
await mkdir(folder, { recursive: true });
for (const character of characters) {
  const page = await browser.newPage();
  page.on("pageerror", (error) => console.error(error));
  await page.goto(`${server.resolvedUrls?.local[0]}throws.html`);
  await page.waitForFunction(() => "throws" in window);
  const sheet = await page.evaluate(
    async ([character, dice, moments]) => {
      const [width, height] = [640, 360];
      const pictures = window.throws.draw(
        {
          characters: [character, (character + 1) % 6],
          pads: [2, 9],
          dice,
          pickedAt: 2100,
          width,
          height,
        },
        moments,
      );
      // Only the middle is worth a look.
      const [cutWidth, cutHeight] = [400, 340];
      const columns = Math.min(4, pictures.length);
      const canvas = document.createElement("canvas");
      canvas.width = columns * cutWidth;
      canvas.height = Math.ceil(pictures.length / columns) * cutHeight;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("The browser cannot draw on a canvas");
      for (const [index, picture] of pictures.entries()) {
        const image = new Image();
        image.src = picture;
        await image.decode();
        const x = (index % columns) * cutWidth;
        const y = Math.floor(index / columns) * cutHeight;
        const [left, top] = [(width - cutWidth) / 2, height - cutHeight];
        const cut = [left, top, cutWidth, cutHeight] as const;
        context.drawImage(image, ...cut, x, y, cutWidth, cutHeight);
        context.font = "20px sans-serif";
        context.fillText(`${moments[index]}`, x + 8, y + 24);
      }
      return canvas.toDataURL("image/webp", 0.8);
    },
    [character, dice, moments] as const,
  );
  const name = await page.evaluate(
    (character) => window.throws.nameOf(character),
    character,
  );
  const picture = Buffer.from(sheet.split(",")[1] ?? "", "base64");
  await writeFile(`${folder}/${name.toLowerCase()}.webp`, picture);
  await page.close();
}
await browser.close();
await server.close();
