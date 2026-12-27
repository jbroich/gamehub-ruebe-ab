import { expect, test } from "vitest";
import { readConfig } from "../src/server/config.ts";

const environment = {
  PORT: "8080",
  GAMEHUB_API_URL: "http://hub/game-api/v1",
  GAMEHUB_INSTANCE_TOKEN: "token",
  GAMEHUB_PUBLIC_URL: "https://game.example.com/",
  GAMEHUB_RETURN_URL: "https://hub.example.com/",
};

test("the pace is normal, unless a test asks for a faster one", () => {
  expect(readConfig(environment).pace).toBe(1);
  expect(readConfig({ ...environment, TEST_PACE: "8" }).pace).toBe(8);
});

test.each(["", "fast", "0", "-1", "0.5", "1000", "Infinity"])(
  "refuses the pace '%s'",
  (pace) => {
    expect(() => readConfig({ ...environment, TEST_PACE: pace })).toThrow(
      "TEST_PACE",
    );
  },
);
