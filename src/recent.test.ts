import { test, expect } from "vitest";
import { startSession, visit, dismiss, closeTabs, togglePin } from "./recent";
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
    pinned: 0,
    closed: [],
  };
  expect(closeTabs(state, "b", "left")).toEqual({
    order: ["b", "a", "c"],
    history: ["a", "c", "b"],
    pinned: 0,
    closed: ["d"],
  });
  expect(closeTabs(state, "b", "right")).toEqual({
    order: ["d", "b"],
    history: ["d", "b"],
    pinned: 0,
    closed: ["a", "c"],
  });
  expect(closeTabs(state, "b", "others").history).toEqual(["b"]);
  expect(closeTabs(state, "c", "one").history[0]).toBe("a");
  expect(closeTabs(state, "missing", "all")).toBe(state);
});
test("closed tabs can reopen once and deleted requests cannot return", () => {
  const state = closeTabs(visit(startSession("a"), "b"), "a", "all");
  expect(state).toEqual({
    pinned: 0,
    order: [],
    history: [],
    closed: ["b", "a"],
  });
  const restored = visit(state, "b");
  expect(restored.closed).toEqual(["a"]);
  expect(dismiss(restored, "a")).toEqual(startSession("b"));
});
test("pins stay left and survive every bulk close", () => {
  const initial = ["b", "c", "d"].reduce(visit, startSession("a"));
  const pinned = togglePin(togglePin(initial, "c"), "b");
  expect(pinned.order).toEqual(["c", "b", "a", "d"]);
  expect(pinned.history).toEqual(initial.history);
  expect(closeTabs(pinned, "a", "others").order).toEqual(["c", "b", "a"]);
  expect(closeTabs(pinned, "d", "left").order).toEqual(["c", "b", "d"]);
  expect(closeTabs(pinned, "c", "right").order).toEqual(["c", "b"]);
  const remaining = closeTabs(pinned, "d", "all");
  expect(remaining.order).toEqual(["c", "b"]);
  expect(remaining.history).toEqual(["c", "b"]);
  expect(remaining.closed).toEqual(["d", "a"]);
  const unpinned = togglePin(pinned, "c");
  expect(unpinned.order).toEqual(["b", "c", "a", "d"]);
  expect(closeTabs(unpinned, "d", "all").order).toEqual(["b"]);
  expect(closeTabs(pinned, "c", "one").pinned).toBe(1);
  expect(dismiss(pinned, "b").pinned).toBe(1);
  expect(dismiss(pinned, "missing").pinned).toBe(2);
});
