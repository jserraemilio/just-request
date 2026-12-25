import type { Req } from "./model";
import type { Bindings, Variable } from "./variables";

type Position = { index: number; before?: string; after?: string };
export type BindingDeletion =
  | {
      kind: "environment";
      item: Bindings["environments"][number];
      position: Position;
      active: boolean;
    }
  | { kind: "variable"; item: Variable; scope: string; position: Position };
export type Deletion =
  | BindingDeletion
  | {
      kind: "request";
      item: Req;
      position: Position;
      tab: number;
      pinned: boolean;
      active: boolean;
    };

// Save only the two neighbors, so independent deletions can be undone out of order.
export function positionOf<T>(
  rows: T[],
  item: T,
  key: (row: T) => string,
): Position {
  const index = rows.indexOf(item);
  return {
    index,
    before: index > 0 ? key(rows[index - 1]) : undefined,
    after: index + 1 < rows.length ? key(rows[index + 1]) : undefined,
  };
}
export function reinsert<T>(
  rows: T[],
  item: T,
  position: Position,
  key: (row: T) => string,
) {
  const next = rows.slice();
  const after = rows.findIndex((row) => key(row) === position.after);
  const before = rows.findIndex((row) => key(row) === position.before);
  next.splice(
    after >= 0 ? after : before >= 0 ? before + 1 : position.index,
    0,
    item,
  );
  return next;
}
export function restoreEnvironment<T extends { id: string; name: string }>(
  rows: T[],
  item: T,
  position: Position,
) {
  const names = new Set(rows.map((row) => row.name.toLowerCase()));
  let name = item.name;
  for (let n = 2; names.has(name.toLowerCase()); n++)
    name = item.name + " " + n;
  return reinsert(rows, { ...item, name }, position, (e) => e.id);
}
export function restoreVariable<T extends Variable>(
  rows: T[],
  item: T,
  position: Position,
) {
  const names = new Set(rows.map((row) => row.name));
  let name = item.name;
  for (let n = 2; names.has(name); n++) name = item.name + "_" + n;
  return reinsert(rows, { ...item, name }, position, (v) => v.name);
}
export function restoreBindings(
  data: Bindings,
  d: BindingDeletion,
): Bindings | undefined {
  if (d.kind === "environment")
    return {
      ...data,
      environments: restoreEnvironment(data.environments, d.item, d.position),
    };
  if (!d.scope)
    return {
      ...data,
      variables: restoreVariable(data.variables, d.item, d.position),
    };
  if (!data.environments.some((e) => e.id === d.scope)) return;
  return {
    ...data,
    environments: data.environments.map((e) =>
      e.id === d.scope
        ? { ...e, variables: restoreVariable(e.variables, d.item, d.position) }
        : e,
    ),
  };
}
