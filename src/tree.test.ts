import { expect, it } from "vitest";
import { example, readProject } from "./project";
import { moveTreeItem, type TreeItem } from "./tree";
const folder = (id: string): TreeItem => ({
  kind: "folder",
  depth: 0,
  ...example.folders.find((f) => f.id === id)!,
});
const row = (index: number): TreeItem => {
  const r = example.requests[index];
  return {
    kind: "request",
    id: r.id,
    name: r.name,
    parentId: r.folderId,
    depth: 1,
    method: r.method,
  };
};
it("moves requests across folders without changing IDs or payloads", () => {
  const change = moveTreeItem(example, row(2), row(6), "before")!.change;
  const restored = readProject({ ...example, ...change });
  const products = restored.requests.filter((r) => r.folderId === "Products");
  expect(products[1]).toEqual({ ...example.requests[2], folderId: "Products" });
  expect(restored.requests).toHaveLength(example.requests.length);
});
it("appends to a folder, including an empty one", () => {
  const requests = example.requests.filter((r) => r.folderId !== "Categories");
  const change = moveTreeItem(
    { ...example, requests },
    row(0),
    folder("Categories"),
    "inside",
  )!.change;
  expect(change.requests!.at(-1)).toEqual({
    ...example.requests[0],
    folderId: "Categories",
  });
});
it("ignores no-op drops and cannot place a parent inside its child", () => {
  expect(moveTreeItem(example, row(0), row(1), "before")).toBeUndefined();
  expect(
    moveTreeItem(example, folder("Products"), folder("Categories"), "after"),
  ).toBeUndefined();
  expect(
    moveTreeItem(example, folder("Users"), folder("Products"), "after")!.change
      .folders![0].id,
  ).toBe("Products");
});
