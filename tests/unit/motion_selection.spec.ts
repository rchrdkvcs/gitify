import { test } from "@japa/runner";
import { SelectionTracker, placeOnBoard } from "../../inertia/lib/motion/selection.js";

test("a newly selected option takes an unselected place without moving the others", ({
  assert,
}) => {
  const pool = ["a", "b", "c", "d", "e"];
  const board = placeOnBoard([], ["d"], pool, 3);
  assert.deepEqual(board, ["d", "a", "b"]);
  assert.deepEqual(placeOnBoard(board, ["d", "e"], pool, 3), ["d", "a", "e"]);
  assert.deepEqual(placeOnBoard(board, ["a"], pool, 3), board);
});

test("a board full of selected options ignores the next one", ({ assert }) => {
  const board = ["a", "b"];
  assert.deepEqual(placeOnBoard(board, ["a", "b", "c"], ["a", "b", "c"], 2), board);
});

test("selection restarts its clock on change and settles in one long frame", ({ assert }) => {
  const tracker = new SelectionTracker();
  tracker.update("ts", false, 1);
  const selected = tracker.update("ts", true, 0.01);
  assert.equal(selected.changed, 0.01);
  assert.isAbove(selected.lit, 0);
  assert.isBelow(selected.lit, 1);
  assert.equal(tracker.update("ts", true, 1000).lit, 1);
  assert.equal(tracker.update("ts", false, 1000).lit, 0);
});
