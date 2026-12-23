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
it("nests an entire branch and promotes it back to the root", () => {
  const moved = moveTreeItem(
    example,
    folder("Products"),
    folder("Carts"),
    "inside",
  )!;
  expect(moved.destination).toBe("Carts");
  const nested = readProject({ ...example, ...moved.change });
  expect(nested.folders.find((f) => f.id === "Products")?.parentId).toBe(
    "Carts",
  );
  expect(nested.folders.find((f) => f.id === "Categories")?.parentId).toBe(
    "Products",
  );
  expect(nested.requests).toEqual(example.requests);
  const promoted = moveTreeItem(
    nested,
    folder("Products"),
    folder("Users"),
    "before",
  )!;
  expect(promoted.change.folders![0]).toMatchObject({
    id: "Products",
    parentId: null,
  });
  expect(
    moveTreeItem(nested, folder("Carts"), folder("Categories"), "inside"),
  ).toBeUndefined();
});
it("places folders next to nested siblings and rejects duplicate names", () => {
  const moved = moveTreeItem(
    example,
    folder("Users"),
    folder("Categories"),
    "after",
  )!;
  expect(
    moved.change
      .folders!.filter((f) => f.parentId === "Products")
      .map((f) => f.id),
  ).toEqual(["Categories", "Users"]);
  const project = {
    ...example,
    folders: example.folders.map((f) =>
      f.id === "Users" ? { ...f, name: "categories" } : f,
    ),
  };
  expect(() =>
    moveTreeItem(project, folder("Users"), folder("Products"), "inside"),
  ).toThrow(/already exists/);
});
