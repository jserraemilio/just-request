import { folderTrail, putFolder, type Project } from "./project";

export type Placement = "before" | "after" | "inside";
export type TreeItem = { id: string; name: string; depth: number } & (
  | { kind: "folder"; parentId: string | null }
  | { kind: "request"; method: string; parentId: string }
);

// The persisted arrays supply the display order within each parent.
export function moveTreeItem(
  project: Project,
  source: TreeItem,
  target: TreeItem,
  placement: Placement,
): { change: Partial<Project>; destination?: string } | undefined {
  if (source.kind === target.kind && source.id === target.id) return;
  if (source.kind === "folder") {
    if (target.kind !== "folder") return;
    const item = project.folders.find((f) => f.id === source.id);
    const anchor = project.folders.find((f) => f.id === target.id);
    if (!item || !anchor) return;
    const parentId = placement === "inside" ? anchor.id : anchor.parentId;
    if (folderTrail(project.folders, parentId).some((f) => f.id === item.id))
      return;

    // Inside means the first subfolder, directly below the highlighted header.
    const folders = project.folders.filter((f) => f !== item);
    const moved = parentId === item.parentId ? item : { ...item, parentId };
    if (moved !== item) putFolder(project.folders, moved);
    const index =
      placement === "inside"
        ? folders.findIndex((f) => f.parentId === parentId)
        : folders.indexOf(anchor) + Number(placement === "after");
    folders.splice(index < 0 ? folders.length : index, 0, moved);
    if (moved === item) {
      const siblings = project.folders.filter((f) => f.parentId === parentId);
      if (
        folders
          .filter((f) => f.parentId === parentId)
          .every((f, i) => f === siblings[i])
      )
        return;
    }
    return { change: { folders }, destination: parentId ?? undefined };
  }
  const item = project.requests.find((r) => r.id === source.id);
  const destination = target.kind === "folder" ? target.id : target.parentId;
  if (!item || !project.folders.some((f) => f.id === destination)) return;
  const requests = project.requests.filter((r) => r !== item);
  let index = requests.length;
  if (target.kind === "request") {
    index = requests.findIndex((r) => r.id === target.id);
    if (index < 0) return;
    if (placement === "after") index++;
  }
  const prev = project.requests.filter((r) => r.folderId === destination);
  if (
    item.folderId === destination &&
    prev.indexOf(item) ===
      requests.slice(0, index).filter((r) => r.folderId === destination).length
  )
    return;
  requests.splice(index, 0, { ...item, folderId: destination });
  return { change: { requests }, destination };
}
