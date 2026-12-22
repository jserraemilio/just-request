import { expect, it } from "vitest";
import { request } from "./model";
import {
  folderPath,
  newProject,
  putFolder,
  readProject,
  removeFolder,
} from "./project";

const root = { id: "api", name: "API", parentId: null };
const child = { id: "nested", name: "Users", parentId: root.id };
const leaf = { id: "v2", name: "V2", parentId: child.id };
const folders = [root, child, leaf];
const project = {
  ...newProject("Personal"),
  folders,
  requests: [request(leaf.id)],
};

it("round-trips an empty folder and a nested request", () => {
  const doc = {
    ...project,
    folders: putFolder(folders, { ...root, id: "empty", name: "Empty" }),
  };
  expect(readProject(JSON.parse(JSON.stringify(doc)))).toEqual(doc);
});
it("keeps request references when moving and renaming an ancestor", () => {
  const moved = putFolder(folders, {
    ...child,
    parentId: null,
    name: "Accounts",
  });
  expect(folderPath(moved, project.requests[0].folderId)).toBe("Accounts / V2");
});
it("prevents recursive moves, sibling duplicates and deletion of nonempty folders", () => {
  expect(() => putFolder(folders, { ...root, parentId: leaf.id })).toThrow(
    /itself/,
  );
  expect(() =>
    putFolder(folders, { ...child, id: "new", name: "users" }),
  ).toThrow(/already/);
  for (const f of folders)
    expect(() => removeFolder(folders, project.requests, f.id)).toThrow(
      /contents/,
    );
  expect(removeFolder(folders, [], leaf.id)).toEqual([root, child]);
});
it("rejects orphaned requests, duplicate IDs and cycles on import", () => {
  expect(() => readProject({ ...project, folders: [] })).toThrow(/Missing/);
  expect(() =>
    readProject({ ...project, folders: [...folders, leaf] }),
  ).toThrow(/Duplicate/);
  expect(() =>
    readProject({
      ...project,
      folders: [{ ...root, parentId: leaf.id }, child, leaf],
    }),
  ).toThrow(/hierarchy/);
});
