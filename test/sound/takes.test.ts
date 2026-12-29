import { expect, test } from "vitest";
import { catalog } from "../../e2e/sound/catalog.ts";
import { findTakes, uses } from "../../src/client/sound/effects/takes.ts";

const listDesigns = () =>
  Object.values(uses)
    .flat()
    .map((use) => (typeof use === "string" ? use : use[0]));

test("every recording belongs to sounds that exist", () => {
  const names = new Set(catalog.map(({ design }) => design.name));
  expect(listDesigns().filter((name) => !names.has(name))).toEqual([]);
});

test("no sound has two recordings", () => {
  const designs = listDesigns();
  const twice = designs.filter((name, index) => designs.indexOf(name) < index);
  expect(twice).toEqual([]);
});

test("no two sounds have the same name", () => {
  const names = catalog.map(({ design }) => design.name);
  expect(new Set(names).size).toBe(names.length);
});

test("one file replaces several sounds, each at its own pitch", () => {
  const found = findTakes({ "./files/horn.ogg": "a", "./files/peel.mp3": "b" });
  expect(found).toEqual(
    new Map([
      ["Marktglocke horn", { addresses: ["a"], pitch: 1 }],
      ["Fasshockey goal", { addresses: ["a"], pitch: 0.7 }],
      ["Schälmaschine peel", { addresses: ["b"], pitch: 1 }],
    ]),
  );
});

test("numbers are versions of the same recording", () => {
  const found = findTakes({
    "./files/die-hit-1.ogg": "first",
    "./files/die-hit-2.ogg": "second",
  });
  expect(found.get("die")?.addresses).toEqual(["first", "second"]);
});

test("a file nobody knows changes nothing", () => {
  expect(findTakes({ "./files/unheard-of.ogg": "a" }).size).toBe(0);
});

test("every file in the folder is used", () => {
  const files = import.meta.glob(
    "../../src/client/sound/effects/files/*.{ogg,mp3,wav}",
  );
  const unused = Object.keys(files).filter(
    (path) => findTakes({ [path]: path }).size === 0,
  );
  expect(unused).toEqual([]);
});
