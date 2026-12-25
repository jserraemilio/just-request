import { expect, it } from "vitest";
import { example, readProject } from "./project";
import {
  appendRootFolder,
  treeLevels,
  moveTreeItem,
  type TreeItem,
} from "./tree";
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
  const products = treeLevels(restored)
    .get("Products")!
    .filter((e) => e.kind === "request")
    .map((e) => e.value);
  expect(products[1]).toMatchObject({
    ...example.requests[2],
    folderId: "Products",
  });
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
  expect(
    treeLevels({ ...example, ...change })
      .get("Categories")!
      .at(-1)?.value,
  ).toMatchObject({
    ...example.requests[0],
    folderId: "Categories",
  });
});
it("ignores no-op drops and cannot place a parent inside its child", () => {
  expect(moveTreeItem(example, row(0), row(1), "before")).toBeUndefined();
  expect(
    moveTreeItem(example, folder("Products"), folder("Categories"), "after"),
  ).toBeUndefined();
  const moved = moveTreeItem(
    example,
    folder("Users"),
    folder("Products"),
    "after",
  )!;
  expect(
    treeLevels({ ...example, ...moved.change }).get(null)![0].value.id,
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
  expect(nested.requests).toMatchObject(example.requests);
  const promoted = moveTreeItem(
    nested,
    { ...folder("Products"), parentId: "Carts" },
    folder("Users"),
    "before",
  )!;
  expect(
    treeLevels({ ...nested, ...promoted.change }).get(null)![0].value,
  ).toMatchObject({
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
    treeLevels({ ...example, ...moved.change })
      .get("Products")!
      .filter((e) => e.kind === "folder")
      .map((e) => e.value.id),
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

it("persists mixed siblings, root requests and complete branches across JSON round trips", () => {
  const save = (doc: typeof example) =>
    readProject(JSON.parse(JSON.stringify(doc)));
  const root = moveTreeItem(example, row(1), folder("Products"), "before")!;
  const first = save({ ...example, ...root.change });
  expect(
    treeLevels(first)
      .get(null)!
      .slice(0, 3)
      .map((e) => e.value.name),
  ).toEqual(["Users", "Get user", "Products"]);
  const nested = moveTreeItem(
    first,
    { ...row(1), parentId: null },
    folder("Categories"),
    "before",
  )!;
  const second = save({ ...first, ...nested.change });
  expect(
    treeLevels(second)
      .get("Products")!
      .slice(0, 3)
      .map((e) => e.value.name),
  ).toEqual(["Get user", "Categories", "List products"]);
  const last = moveTreeItem(second, folder("Categories"), row(5), "after")!;
  const final = save({ ...second, ...last.change });
  expect(
    treeLevels(final)
      .get("Products")!
      .slice(0, 4)
      .map((e) => e.value.name),
  ).toEqual(["Get user", "List products", "Categories", "Get product"]);
  expect(treeLevels(final).get("Categories")![0].value.name).toBe(
    "List categories",
  );
});

it("appends a root folder after unpositioned requests and preserves mixed order", () => {
  const project = {
    ...example,
    requests: example.requests.map((r) => ({ ...r, folderId: null })),
  };
  const before = treeLevels(project)
    .get(null)!
    .map((r) => r.value.id);
  const change = appendRootFolder(project, [
    ...project.folders,
    { id: "new", name: "New", parentId: null },
  ]);
  expect(
    treeLevels({ ...project, ...change })
      .get(null)
      ?.map((r) => r.value.id),
  ).toEqual([...before, "new"]);
});
