import { folderTrail, putFolder, type Project, type Folder } from "./project";
import type { Req } from "./model";

export type Placement = "before" | "after" | "inside";
export type TreeItem = {
  id: string;
  name: string;
  depth: number;
  parentId: string | null;
} & ({ kind: "folder" } | { kind: "request"; method: string });

type Entry =
  { kind: "folder"; value: Folder } | { kind: "request"; value: Req };
export const treeKey = (entry: Pick<TreeItem, "kind" | "id">) =>
  entry.kind + ":" + entry.id;
const entryKey = (entry: Entry) =>
  treeKey({ kind: entry.kind, id: entry.value.id });
const parent = (entry: Entry) =>
  entry.kind === "folder" ? entry.value.parentId : entry.value.folderId;

// New rows follow positioned siblings. Unordered projects retain their original order.
export function treeLevels(project: Project) {
  const entries: Entry[] = [
    ...project.folders.map((value) => ({ kind: "folder" as const, value })),
    ...project.requests.map((value) => ({ kind: "request" as const, value })),
  ];
  const levels = Map.groupBy(entries, parent);
  for (const rows of levels.values()) {
    rows.sort(
      (a, b) => (a.value.position ?? Infinity) - (b.value.position ?? Infinity),
    );
  }
  return levels;
}

export function moveTreeItem(
  project: Project,
  source: TreeItem,
  target: TreeItem,
  placement: Placement,
): { change: Partial<Project>; destination?: string } | undefined {
  const levels = treeLevels(project);
  const siblings = levels.get(target.parentId);
  const anchor = siblings?.find((e) => entryKey(e) === treeKey(target));
  const item = levels
    .get(source.parentId)
    ?.find((e) => entryKey(e) === treeKey(source));
  if (!anchor || !item || anchor === item) return;
  const inside = placement === "inside";
  if (inside && anchor.kind !== "folder") return;
  const destination = inside ? anchor.value.id : parent(anchor);
  const previous = levels.get(destination) ?? [];
  const next = previous.filter((e) => e !== item);
  const index = inside
    ? item.kind === "folder"
      ? 0
      : next.length
    : next.indexOf(anchor) + Number(placement === "after");
  next.splice(index, 0, item);
  if (next.every((e, i) => e === previous[i])) return;

  if (item.kind === "folder" && item.value.parentId !== destination) {
    if (
      folderTrail(project.folders, destination).some(
        (f) => f.id === item.value.id,
      )
    )
      return;
    putFolder(project.folders, { ...item.value, parentId: destination });
  }
  // Only the destination needs renumbering. References and other branches stay intact.
  const positions = new Map(next.map((e, i) => [e.value, i]));
  const folders = project.folders.map((f) =>
    positions.has(f)
      ? { ...f, parentId: destination, position: positions.get(f) }
      : f,
  );
  const requests = project.requests.map((r) =>
    positions.has(r)
      ? { ...r, folderId: destination, position: positions.get(r) }
      : r,
  );
  return {
    change: { folders, requests },
    destination: destination ?? undefined,
  };
}

// An unpositioned folder normally sorts before unpositioned requests. Assign
// explicit positions only to siblings, retaining the current mixed order.
export function appendFolder(project: Project, folder: Folder) {
  const folders = putFolder(project.folders, folder);
  const rows = treeLevels(project).get(folder.parentId) ?? [];
  const positions = new Map(rows.map((row, index) => [row.value, index]));
  return {
    folders: folders.map((f) =>
      f.parentId === folder.parentId
        ? { ...f, position: positions.get(f) ?? rows.length }
        : f,
    ),
    requests: project.requests.map((r) =>
      r.folderId === folder.parentId ? { ...r, position: positions.get(r) } : r,
    ),
  };
}
