import { z } from "zod";
import type { Req } from "./model";

export const variableName = /^[A-Za-z_][A-Za-z0-9_.-]*$/;
const rows = z
  .array(
    z.object({
      name: z.string().regex(variableName),
      value: z.string(),
      secret: z.boolean().optional(),
    }),
  )
  .refine((list) => new Set(list.map((v) => v.name)).size === list.length);
export const bindingsSchema = z.object({
  variables: rows,
  environments: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().trim().min(1),
        color: z
          .string()
          .regex(/^#[0-9a-f]{6}$/i)
          .nullable()
          .optional(),
        variables: rows,
      }),
    )
    .refine(
      (list) =>
        new Set(list.map((e) => e.id)).size === list.length &&
        new Set(list.map((e) => e.name.toLowerCase())).size === list.length,
    ),
});
export type Bindings = z.infer<typeof bindingsSchema>;
export type Variable = Bindings["variables"][number];
export type Values = Map<
  string,
  { value: string; source: string; secret?: boolean }
>;
export function valuesFor(bindings?: Bindings, id?: string): Values {
  const values: Values = new Map();
  for (const v of bindings?.variables ?? [])
    values.set(v.name, { value: v.value, secret: v.secret, source: "Project" });
  const env = bindings?.environments.find((e) => e.id === id);
  if (env)
    for (const v of env.variables)
      values.set(v.name, {
        value: v.value,
        secret: v.secret,
        source: env.name,
      });
  return values;
}

export function missing(values: Values, name: string) {
  const entry = values.get(name);
  return !entry || (!!entry.secret && !entry.value);
}
export const token = /\{\{\s*([^{}]*?)\s*\}\}/g;
// Substitute once. Values are data, never a second template.
export function resolveRequest(request: Req, values: Values): Req {
  function read(_: string, key: string) {
    const entry = values.get(key);
    if (!entry) throw Error("Unknown variable: {{" + key + "}}");
    if (entry.secret && !entry.value)
      throw Error("Fill in secret variable: " + key);
    return entry.value;
  }
  const expand = (text: string) => text.replace(token, read);
  const [base, ...fragment] = request.url.split("#");
  const q = base.indexOf("?");
  const url =
    (q < 0
      ? expand(base)
      : expand(base.slice(0, q + 1)) +
        base
          .slice(q + 1)
          .replace(token, (match, key) =>
            encodeURIComponent(read(match, key)),
          )) + (fragment.length ? "#" + expand(fragment.join("#")) : "");
  let quoted = false,
    start = 0;
  const body = request.body.replace(token, (match, key, offset) => {
    for (let i = start; i < offset; i++) {
      if (request.body[i] === "\\" && quoted) i++;
      else if (request.body[i] === '"') quoted = !quoted;
    }
    start = offset + match.length;
    const value = read(match, key);
    return quoted ? JSON.stringify(value).slice(1, -1) : value;
  });
  return {
    ...request,
    url,
    body,
    token: expand(request.token),
    headers: request.headers.map((h) =>
      h.on && h.key ? { ...h, key: expand(h.key), value: expand(h.value) } : h,
    ),
  };
}

export function completion(text: string, cursor: number) {
  const prefix = text.slice(0, cursor).match(/\{\{([\w.-]*)$/);
  if (!prefix) return null;
  const tail = text.slice(cursor).match(/^[\w.-]*\}{1,2}/)?.[0] ?? "";
  return {
    start: cursor - prefix[1].length,
    end: cursor + tail.length,
    query: prefix[1].toLowerCase(),
  };
}

// A manual completion can start at any caret or replace a selection. Inside a
// template reuse both delimiters, including the closing braces added by Monaco.
export function variableTarget(
  text: string,
  cursor: number,
  manual?: { start: number; end: number },
) {
  const match = completion(text, cursor);
  if (match)
    return {
      ...match,
      start: match.start - 2,
      end: Math.max(match.end, manual?.end ?? 0),
    };
  if (!manual || cursor < manual.start) return null;
  const query = text.slice(manual.start, cursor);
  if (!/^[\w.-]*$/.test(query)) return null;
  return {
    start: manual.start,
    end: Math.max(cursor, manual.end),
    query: query.toLowerCase(),
  };
}

export function defineVariable(
  bindings: Bindings | undefined,
  scope: string,
  variable: Variable,
): Bindings {
  const data = bindings ?? { variables: [], environments: [] };
  function upsert(rows: Variable[]) {
    const index = rows.findIndex((row) => row.name === variable.name);
    return index < 0
      ? [...rows, variable]
      : rows.with(index, { ...rows[index], ...variable });
  }
  if (!scope) return { ...data, variables: upsert(data.variables) };
  return {
    ...data,
    environments: data.environments.map((e) =>
      e.id === scope ? { ...e, variables: upsert(e.variables) } : e,
    ),
  };
}

// Offsets always refer to the template, including both pairs of braces.
export function variableSpans(text: string) {
  if (!text.includes("{{")) return [];
  return Array.from(text.matchAll(token)).flatMap((match) => {
    const name = match[1];
    if (!variableName.test(name) || /[\r\n]/.test(match[0])) return [];
    const start = match.index;
    const label = start + match[0].indexOf(name);
    return [{ start, label, name, end: start + match[0].length }];
  });
}

export function variableAt(text: string, pos: number, backward: boolean) {
  return variableSpans(text).find(({ start, end }) =>
    backward ? start < pos && pos <= end : start <= pos && pos < end,
  );
}
