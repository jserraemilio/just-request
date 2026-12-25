import { expect, it } from "vitest";
import {
  positionOf,
  restoreBindings,
  restoreEnvironment,
  restoreVariable,
} from "./deletion";

const envs = ["A", "B", "C", "D"].map((name) => ({
  name,
  id: name,
  variables: [],
}));
const key = (e: (typeof envs)[number]) => e.id;
it("restores adjacent deletions even when undone out of order", () => {
  const [a, b, c, d] = envs;
  const first = positionOf(envs, b, key);
  const second = positionOf([a, c, d], c, key);
  const partial = restoreEnvironment([a, d], b, first);
  expect(restoreEnvironment(partial, c, second)).toEqual(envs);
});
it("keeps the original and the replacement on name conflicts", () => {
  const replacement = { ...envs[1], id: "new", name: "b" };
  expect(
    restoreEnvironment([replacement], envs[1], { index: 0 }).map((e) => e.name),
  ).toEqual(["B 2", "b"]);
  const old = { name: "host", value: "old" },
    current = { ...old, value: "new" };
  expect(restoreVariable([current], old, { index: 0 })).toEqual([
    { name: "host_2", value: "old" },
    current,
  ]);
});
it("never restores a variable to a different scope", () => {
  const missing = restoreBindings(
    { variables: [], environments: envs },
    {
      kind: "variable",
      scope: "missing",
      item: { name: "host", value: "old" },
      position: { index: 0 },
    },
  );
  expect(missing).toBeUndefined();
});
