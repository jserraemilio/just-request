import { test, expect } from "vitest";
import { startSession, visit, dismiss } from "./recent";
test("visits preserve positions and evict only the least recently used request", () => {
  const five = ["b", "c", "d", "e"].reduce(visit, startSession("a"));
  const back = visit(five, "a");
  expect(back.order).toEqual(five.order);
  expect(visit(back, "a")).toBe(back);
  const next = visit(back, "f");
  expect(next.order).toEqual(["a", "c", "d", "e", "f"]);
  expect(next.history).toEqual(["f", "a", "e", "d", "c"]);
});
test("closing the active request returns to the previous one, not its neighbor", () => {
  const state = ["b", "c", "a"].reduce(visit, startSession("a"));
  expect(dismiss(state, "a").history[0]).toBe("c");
  expect(dismiss(state, "c").history[0]).toBe("a");
  expect(startSession("z").order).toEqual(["z"]);
});
