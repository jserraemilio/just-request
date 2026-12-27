import { expect, it } from "vitest";
import { pair, parse, request, sync } from "./model";
import { newProject, readProject } from "./project";
import {
  defineVariable,
  completion,
  variableTarget,
  variableAt,
  variableSpans,
  resolveRequest,
  valuesFor,
} from "./variables";

const bindings = {
  variables: [
    { name: "host", value: "https://api.example" },
    { name: "query", value: 'a&"b" + #/' },
    { name: "limit", value: "10" },
  ],
  environments: [
    {
      id: "dev",
      name: "Development",
      variables: [
        { name: "host", value: "http://localhost:3000" },
        { name: "token", value: "secret" },
      ],
    },
  ],
};
const values = valuesFor(bindings, "dev");
it("keeps the original template and uses the selected scope", () => {
  const r = {
    ...request(null),
    url: "{{host}}/items?search={{query}}&limit={{limit}}",
    token: "{{token}}",
    headers: [
      pair("X-{{limit}}", "{{token}}"),
      { ...pair("X", "{{missing}}"), on: false },
    ],
  };
  const result = resolveRequest(r, values);
  expect(result.url).toBe(
    "http://localhost:3000/items?search=a%26%22b%22%20%2B%20%23%2F&limit=10",
  );
  expect(result.headers[0]).toEqual(pair("X-10", "secret"));
  expect(result.token).toBe("secret");
  expect(r.token).toBe("{{token}}");
  expect(valuesFor(bindings).get("host")?.value).toBe("https://api.example");
  expect(() => resolveRequest(r, valuesFor(bindings))).toThrow("{{token}}");
});
it("escapes JSON strings and allows unquoted numeric variables", () => {
  const r = { ...request(null), body: '{"q":"{{query}}","n":{{limit}}}' };
  expect(JSON.parse(resolveRequest(r, values).body)).toEqual({
    q: bindings.variables[1].value,
    n: 10,
  });
});
it("preserves templates in both directions between params and URL", () => {
  const url = sync("{{host}}", [pair("{{limit}}", "prefix {{query}}")]);
  expect(url).toBe("{{host}}?{{limit}}=prefix+{{query}}");
  expect(parse(url)[0].value).toBe("prefix {{query}}");
});
it("checks duplicate names at import and accepts old files", () => {
  const project = newProject("Test");
  expect(readProject(project)).toEqual(project);
  expect(readProject({ ...project, bindings }).bindings).toEqual(bindings);
  expect(() =>
    readProject({
      ...project,
      bindings: {
        ...bindings,
        variables: [...bindings.variables, bindings.variables[0]],
      },
    }),
  ).toThrow();
});
it("replaces existing closing braces and ignores ordinary input", () => {
  expect(completion("x/{{li}}", 6)).toEqual({ start: 4, end: 8, query: "li" });
  expect(completion("test", 4)).toBeNull();
});

it("defines URL variables in the chosen scope without modifying saved data", () => {
  const project = defineVariable(undefined, "", {
    name: "baseUrl",
    value: "https://api.example",
  });
  expect(valuesFor(project).get("baseUrl")?.source).toBe("Project");
  const next = defineVariable(bindings, "dev", { name: "id", value: "42" });
  expect(valuesFor(next).has("id")).toBe(false);
  expect(valuesFor(next, "dev").get("id")).toEqual({
    source: "Development",
    value: "42",
  });
  expect(valuesFor(bindings, "dev").has("id")).toBe(false);
});

it("updates only the selected source without duplicating variables", () => {
  const local = defineVariable(bindings, "dev", {
    name: "host",
    value: "https://edited.test",
  });
  expect(local.environments[0].variables.length).toBe(2);
  expect(valuesFor(local, "dev").get("host")?.value).toBe(
    "https://edited.test",
  );
  expect(valuesFor(local).get("host")?.value).toBe("https://api.example");
  const shared = defineVariable(local, "", {
    name: "host",
    value: "https://shared.test",
  });
  expect(shared.variables.length).toBe(bindings.variables.length);
  expect(valuesFor(shared).get("host")?.value).toBe("https://shared.test");
  expect(valuesFor(shared, "dev").get("host")?.value).toBe(
    "https://edited.test",
  );
  expect(valuesFor(bindings, "dev").get("host")?.value).toBe(
    "http://localhost:3000",
  );
});

it("offers manual variables at the caret, over selections and inside template pairs", () => {
  expect(variableTarget("a/b", 2, { start: 2, end: 2 })).toEqual({
    start: 2,
    end: 2,
    query: "",
  });
  expect(variableTarget("hello", 1, { start: 1, end: 4 })).toEqual({
    start: 1,
    end: 4,
    query: "",
  });
  expect(variableTarget("{{ho}}/", 4, { start: 4, end: 4 })).toEqual({
    start: 0,
    end: 6,
    query: "ho",
  });
  expect(variableTarget("x/Ho", 4, { start: 2, end: 4 })).toEqual({
    start: 2,
    end: 4,
    query: "ho",
  });
});

it("treats only complete single-line names as atomic variable spans", () => {
  const text = "{{ a }}{{b.c}}/x/{{partial";
  expect(variableSpans(text)).toEqual([
    { start: 0, end: 7, label: 3, name: "a" },
    { start: 7, end: 14, label: 9, name: "b.c" },
  ]);
  expect(variableAt(text, 7, true)?.name).toBe("a");
  expect(variableAt(text, 7, false)?.name).toBe("b.c");
  expect(variableAt(text, 0, true)).toBeUndefined();
  expect(variableAt(text, 14, false)).toBeUndefined();
  expect(variableSpans("{{}} {{ bad name }} {{\na}}")).toEqual([]);
});
