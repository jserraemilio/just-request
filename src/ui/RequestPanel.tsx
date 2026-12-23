import { VariableInput } from "./VariableInput";
import { SlidersHorizontal, List, Braces, LockKeyhole } from "lucide-react";
import type { Req } from "../model";
import { Suspense } from "react";
import { Editor } from "./LazyEditor";
import { Fields } from "./Fields";
import { sync } from "../model";
export function RequestPanel({
  r,
  active,
  pane,
  tab,
  change,
  ratio,
  light,
  wrap,
}: {
  r: Req;
  active: string;
  pane: string;
  tab: (value: string) => void;
  change: (patch: Partial<Req>) => void;
  ratio: number | undefined;
  light: boolean;
  wrap: boolean;
}) {
  return (
    <section style={ratio ? { flex: "0 0 " + ratio + "%" } : undefined}>
      <nav>
        {["Params", "Headers", "Body", "Auth"].map((x, i) => (
          <button
            key={x}
            className={pane === x ? "active" : ""}
            onClick={() => tab(x)}
          >
            {[<SlidersHorizontal />, <List />, <Braces />, <LockKeyhole />][i]}
            {x}
            {i < 2 && <small>{(i ? r.headers : r.params).length}</small>}
          </button>
        ))}
      </nav>
      <div className="overflow-auto flex-1">
        {pane === "Body" ? (
          <Suspense>
            <Editor
              key={active}
              light={light}
              wrap={wrap}
              value={r.body}
              change={(body) => change({ body })}
            />
          </Suspense>
        ) : pane === "Auth" ? (
          <label className="auth-field">
            Bearer token
            <VariableInput
              type="password"
              placeholder="Enter token"
              value={r.token}
              update={(token) => change({ token })}
            />
            <span>
              Stored in plain text in local recovery and saved projects.
            </span>
          </label>
        ) : (
          <Fields
            rows={pane === "Params" ? r.params : r.headers}
            update={(rows) =>
              change(
                pane === "Params"
                  ? { params: rows, url: sync(r.url, rows) }
                  : { headers: rows },
              )
            }
          />
        )}
      </div>
    </section>
  );
}
