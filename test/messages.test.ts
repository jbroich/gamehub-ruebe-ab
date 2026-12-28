import { expect, test } from "vitest";
import { parseClientMessage } from "../src/shared/messages.ts";

const input = {
  type: "INPUT",
  step: 12,
  seenStep: 5,
  x: -1,
  z: 0.5,
  jump: false,
  shove: true,
};

test("accepts what pages send", () => {
  for (const message of [
    { type: "START" },
    { type: "PICK_CHARACTER", character: 0 },
    { type: "PICK_CHARACTER", character: 5 },
    { type: "SET_ROUNDS", rounds: 12 },
    { type: "DECIDE", kind: "WAY", choice: 97 },
    { type: "DECIDE", kind: "DUEL", choice: "PASS" },
    input,
    { ...input, seenStep: 5.217 },
  ]) {
    expect(parseClientMessage(JSON.stringify(message))).toEqual(message);
  }
});

test.each([
  ["no JSON", "{"],
  ["no object", "null"],
  ["a list", "[]"],
  ["an unknown type", { type: "WIN" }],
  ["no type", { ...input, type: undefined }],
  ["additional fields", { type: "START", now: true }],
  ["an unknown character", { type: "PICK_CHARACTER", character: 6 }],
  ["half a character", { type: "PICK_CHARACTER", character: 0.5 }],
  ["a character as text", { type: "PICK_CHARACTER", character: "1" }],
  [
    "a character for someone else",
    { type: "PICK_CHARACTER", character: 1, player: 2 },
  ],
  ["endless rounds", { type: "SET_ROUNDS", rounds: 100 }],
  ["rounds as text", { type: "SET_ROUNDS", rounds: "5" }],
  ["an unknown decision", { type: "DECIDE", kind: "WIN", choice: 1 }],
  ["a decision without a kind", { type: "DECIDE", choice: 1 }],
  ["an unknown choice", { type: "DECIDE", kind: "DIE", choice: "ALL" }],
  ["no choice", { type: "DECIDE", kind: "DIE", choice: null }],
  ["two choices", { type: "DECIDE", kind: "DIE", choice: [1, 2] }],
  ["a negative choice", { type: "DECIDE", kind: "DIE", choice: -1 }],
  [
    "a decision for another figure",
    { type: "DECIDE", kind: "DIE", choice: 1, figure: 2 },
  ],
  ["an own position", { ...input, y: 3 }],
  ["a missing field", { ...input, seenStep: undefined }],
  ["half a step", { ...input, step: 1.5 }],
  ["a negative step", { ...input, step: -1 }],
  ["a step beyond all numbers", { ...input, step: 1e300 }],
  ["a step as text", { ...input, seenStep: "5" }],
  ["a glance into the past", { ...input, seenStep: -0.5 }],
  ["a glance beyond all numbers", { ...input, seenStep: 1e300 }],
  ["running too fast", { ...input, x: 1.01 }],
  ["running nowhere", { ...input, z: null }],
  [
    "a direction beyond all numbers",
    JSON.stringify(input).replace("0.5", "1e999"),
  ],
  ["a key that is neither up nor down", { ...input, jump: 1 }],
])("refuses %s", (_, message) => {
  const text = typeof message === "string" ? message : JSON.stringify(message);
  expect(parseClientMessage(text)).toBeUndefined();
});
