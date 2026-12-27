import type { EditorOptions } from "./EditorSettings";
import { BearerToken } from "./BearerToken";
import { SlidersHorizontal, List, Braces, LockKeyhole } from "lucide-react";
import type { Req } from "../model";
import { Suspense, type ReactNode } from "react";
import { Editor } from "./LazyEditor";
import { Fields } from "./Fields";
import { sync } from "../model";
export function RequestPanel({
  children,
  r,
  active,
  pane,
  tab,
  change,
  editor,
}: {
  children: ReactNode;
  r: Req;
  active: string;
  pane: string;
  tab: (value: string) => void;
  change: (patch: Partial<Req>) => void;
  editor: EditorOptions;
}) {
  return (
    <section id="request-panel" aria-label="Request">
      {children}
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
              options={editor}
              value={r.body}
              change={(body) => change({ body })}
            />
          </Suspense>
        ) : pane === "Auth" ? (
          <BearerToken
            key={active}
            value={r.token}
            update={(token) => change({ token })}
          />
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
