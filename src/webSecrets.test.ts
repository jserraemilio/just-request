import { expect, it } from "vitest";
import { example } from "./project";
import { startSession } from "./recent";
import { restore, snapshot } from "./session";
import { publicSession, publicProject } from "./webSecrets";
import { valuesFor, resolveRequest } from "./variables";

it("keeps live credentials but excludes them from web exports, saved and draft copies", () => {
  const request = {
    ...example.requests[0],
    token: "private-token {{api}}",
    headers: [
      { key: "AUTHORIZATION", value: "private-header", on: true, note: "" },
    ],
  };
  const project = {
    ...example,
    requests: [request],
    bindings: {
      variables: [
        { name: "api", value: "private-api" },
        { name: "base", value: "public" },
      ],
      environments: [
        {
          id: "e",
          name: "Local",
          variables: [
            { name: "password", value: "private-value", secret: true },
          ],
        },
      ],
    },
  };
  const saved = structuredClone(project);
  saved.requests[0].token = "private-old";
  saved.bindings.environments[0].variables[0].secret = false;
  const data = snapshot(
    publicSession({
      project,
      saved,
      path: "",
      tabs: startSession(request.id),
      expanded: [],
      panels: {},
    }),
  );
  expect(JSON.stringify(data)).not.toContain("private-");
  expect(JSON.stringify(publicProject(project))).not.toContain("private-");
  const restored = restore(data).project;
  expect(valuesFor(restored.bindings, "e").get("password")).toMatchObject({
    secret: true,
    value: "",
  });
  expect(valuesFor(restored.bindings).get("base")?.value).toBe("public");
  expect(resolveRequest(request, valuesFor(project.bindings)).token).toBe(
    "private-token private-api",
  );
});
