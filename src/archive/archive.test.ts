import { expect, it } from "vitest";
import { pack, unpack } from "./archive";
import { encode, decode } from "./codec";
import { example } from "../project";
import { startSession } from "../recent";
import { valuesFor, resolveRequest, missing } from "../variables";
import { pair } from "../model";
const req = {
  ...example.requests[0],
  token: "{{apiKey}}",
  headers: [
    pair("Authorization", "Bearer private-auth"),
    pair("X-Api-Key", "private-custom"),
  ],
};
const project = {
  ...example,
  requests: [req],
  bindings: {
    variables: [
      { name: "host", value: "public-host" },
      { name: "apiKey", value: "private-global" },
    ],
    environments: [
      {
        id: "prod",
        name: "Prod",
        variables: [
          { name: "apiKey", value: "private-prod" },
          { name: "other", secret: true, value: "private-password" },
        ],
      },
    ],
  },
};
const saved = { ...project, requests: [{ ...req, token: "private-saved" }] };
const item = {
  project,
  saved,
  path: "private-path",
  environment: "prod",
  tabs: startSession(req.id),
  expanded: [],
  panels: {},
};
it("redacts both versions and retains required fields and Auth placeholders", () => {
  const text = pack([item], false, true, undefined, "");
  expect(text).not.toContain("private-");
  const s = unpack(text).sessions[0];
  expect(s.project.requests[0].token).toBe("{{apiKey}}");
  const values = valuesFor(s.project.bindings, "prod");
  expect(values.get("host")?.value).toBe("public-host");
  expect(missing(values, "apiKey")).toBe(true);
  expect(() => resolveRequest(req, values)).toThrow("apiKey");
  expect(req.token).toBe("{{apiKey}}");
});
it("requires a password for secrets and excludes drafts when requested", () => {
  expect(() => pack([item], true, true, undefined, "")).toThrow("password");
  const s = unpack(pack([item], false, false, undefined, "")).sessions[0];
  expect(s.project.requests[0].token).toBe("");
  expect(s.environment).toBeUndefined();
  expect(() => unpack("{}")).toThrow();
});
it("roundtrips multiple projects with fresh ids, settings, password and tamper checks", async () => {
  const text = pack(
    [item, item],
    true,
    true,
    { prefs: { fontSize: 16 }, workbench: false },
    "test",
  );
  expect(text).not.toContain("private-path");
  const bytes = await encode(text, "test");
  expect(new TextDecoder().decode(bytes)).not.toContain("private-");
  const { sessions, settings } = unpack(await decode(bytes, "test"));
  expect(settings?.prefs.fontSize).toBe(16);
  expect(sessions[0].slot).not.toBe(sessions[1].slot);
  expect(sessions[1].saved?.requests[0].token).toBe("private-saved");
  expect(sessions[0].project.bindings).toEqual(project.bindings);
  await expect(decode(bytes, "wrong")).rejects.toThrow("password");
  bytes[bytes.length - 1] ^= 1;
  await expect(decode(bytes, "test")).rejects.toThrow("damaged");
}, 20000);
