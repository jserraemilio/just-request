import { test, expect } from "vitest";
import { startSession, visit, dismiss, closeTabs } from "./recent";
test("opening many requests keeps every tab in insertion order", () => {
  const ids = Array.from({ length: 500 }, (_, i) => String(i));
  const tabs = ids.slice(1).reduce(visit, startSession(ids[0]));
  const back = visit(tabs, ids[0]);
  expect(back.order).toEqual(ids);
  expect(visit(back, ids[0])).toBe(back);
  const next = visit(back, "new");
  expect(next.order).toEqual([...ids, "new"]);
  expect(next.history.slice(0, 3)).toEqual(["new", "0", "499"]);
});
test("closing the active request returns to the previous one, not its neighbor", () => {
  const state = ["b", "c", "a"].reduce(visit, startSession("a"));
  expect(dismiss(state, "a").history[0]).toBe("c");
  expect(dismiss(state, "c").history[0]).toBe("a");
  expect(startSession("z").order).toEqual(["z"]);
});
test("bulk close uses the reordered strip and retains focus history", () => {
  const state = {
    order: ["d", "b", "a", "c"],
    history: ["a", "d", "c", "b"],
    closed: [],
  };
  expect(closeTabs(state, "b", "left")).toEqual({
    order: ["b", "a", "c"],
    history: ["a", "c", "b"],
    closed: ["d"],
  });
  expect(closeTabs(state, "b", "right")).toEqual({
    order: ["d", "b"],
    history: ["d", "b"],
    closed: ["a", "c"],
  });
  expect(closeTabs(state, "b", "others").history).toEqual(["b"]);
  expect(closeTabs(state, "c", "one").history[0]).toBe("a");
  expect(closeTabs(state, "missing", "all")).toBe(state);
});
test("closed tabs can reopen once and deleted requests cannot return", () => {
  const state = closeTabs(visit(startSession("a"), "b"), "a", "all");
  expect(state).toEqual({ order: [], history: [], closed: ["b", "a"] });
  const restored = visit(state, "b");
  expect(restored.closed).toEqual(["a"]);
  expect(dismiss(restored, "a")).toEqual(startSession("b"));
});
