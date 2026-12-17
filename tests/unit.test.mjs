import test from "node:test";
import assert from "node:assert/strict";
import { normalize, move } from "../inventory.mjs";
test("names", () => {
  for (const bad of [" ", "..", "a/b", "a\nb", "__id__", "a".repeat(81)])
    assert.throws(() => normalize(bad));
  assert.equal(normalize(" Rice "), "Rice");
});
test("filtered reorder keeps hidden slots", () =>
  assert.deepEqual(move(["a", "b", "c"], ["a", "c"], "c", "a"), [
    "c",
    "b",
    "a",
  ]));
