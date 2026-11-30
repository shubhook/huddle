import { expect, test } from "bun:test";
import { endsIn } from "./format";

const now = Date.parse("2026-11-30T12:00:00Z");
const at = (ms: number) => new Date(now + ms).toISOString();

test.each([
  [30_000, "Ending now"],
  [-5_000, "Ending now"],
  [45 * 60_000, "Ends in 45 min"],
  [3 * 60 * 60_000, "Ends in 3 h"],
  [23.6 * 60 * 60_000, "Ends in 24 h"],
  [26 * 60 * 60_000, "Ends in 1 day"],
  [7 * 24 * 60 * 60_000, "Ends in 7 days"],
])("%p ms left reads %p", (ms, label) => {
  expect(endsIn(at(ms), now)).toBe(label);
});
