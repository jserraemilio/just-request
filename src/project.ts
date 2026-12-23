import { bindingsSchema } from "./variables";
import { z } from "zod";
import { parse, type Req, sample } from "./model";

const name = z.string().refine((value) => value.trim().length > 0);
const folderSchema = z.object({
  id: name,
  name,
  parentId: z.string().nullable(),
  position: z.number().int().nonnegative().optional(),
});
const pair = z.object({
  key: z.string(),
  value: z.string(),
  note: z.string().default(""),
  on: z.boolean(),
  raw: z.string().optional(),
});
const requestSchema = z.object({
  id: name,
  name,
  method: name,
  url: z.string(),
  body: z.string(),
  token: z.string(),
  params: z.array(pair),
  headers: z.array(pair),
  folderId: name.nullable(),
  position: z.number().int().nonnegative().optional(),
});
const projectSchema = z.object({
  version: z.literal(1),
  id: name,
  name,
  folders: z.array(folderSchema),
  bindings: bindingsSchema.optional(),
  requests: z.array(requestSchema),
});
export type Folder = z.infer<typeof folderSchema>;
export type Project = z.infer<typeof projectSchema>;

export function newProject(name: string): Project {
  return {
    version: 1,
    id: crypto.randomUUID(),
    name,
    folders: [],
    requests: [],
  };
}
export function folderTrail(folders: Folder[], id: string | null) {
  const result: Folder[] = [];
  const seen = new Set<string>();
  while (id !== null) {
    const folder = folders.find((f) => f.id === id);
    if (!folder || seen.has(id)) throw Error("Invalid folder hierarchy");
    seen.add(id);
    result.unshift(folder);
    id = folder.parentId;
  }
  return result;
}
export function folderPath(folders: Folder[], id: string | null) {
  return folderTrail(folders, id)
    .map((f) => f.name)
    .join(" / ");
}
export function putFolder(folders: Folder[], folder: Folder) {
  const peers = folders.filter((f) => f.id !== folder.id);
  if (
    peers.some(
      (f) =>
        f.parentId === folder.parentId &&
        f.name.toLowerCase() === folder.name.toLowerCase(),
    )
  )
    throw Error("A folder with that name already exists here");
  if (folderTrail(folders, folder.parentId).some((f) => f.id === folder.id))
    throw Error("Cannot move a folder inside itself");
  return peers.length === folders.length
    ? [...folders, folder]
    : folders.map((f) => (f.id === folder.id ? folder : f));
}
export function removeFolder(folders: Folder[], requests: Req[], id: string) {
  if (
    folders.some((f) => f.parentId === id) ||
    requests.some((r) => r.folderId === id)
  )
    throw Error("Move the contents before deleting this folder");
  return folders.filter((f) => f.id !== id);
}
export function readProject(value: unknown, preserveRows = false): Project {
  const parsed = projectSchema.safeParse(value);
  if (!parsed.success) throw Error("Invalid Just Request project file");
  const project = parsed.data;
  const folders = new Set(project.folders.map((f) => f.id));
  if (
    folders.size !== project.folders.length ||
    new Set(project.requests.map((r) => r.id)).size !== project.requests.length
  )
    throw Error("Duplicate project identifiers");
  for (const folder of project.folders) folderTrail(project.folders, folder.id);
  for (const r of project.requests) {
    if (r.folderId !== null && !folders.has(r.folderId))
      throw Error("Missing request folder");
    if (!preserveRows) r.params = parse(r.url, r.params);
  }
  return project;
}
export const example: Project = {
  ...newProject("DummyJSON API"),
  folders: Array.from(
    new Set(sample.map((r) => r.folderId).filter((id) => id !== null)),
    (id) => ({
      id,
      name: id,
      parentId: id === "Categories" ? "Products" : null,
    }),
  ),
  bindings: {
    variables: [
      { name: "baseUrl", value: "https://dummyjson.com" },
      { name: "pageSize", value: "10" },
    ],
    environments: [],
  },
  requests: sample,
};
