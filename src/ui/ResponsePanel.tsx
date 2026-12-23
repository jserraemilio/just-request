import type { EditorOptions } from "./EditorSettings";
import { Menu } from "@base-ui/react/menu";
import { overlays } from "./overlays";
import "./response.css";
import { demo } from "../model";
import type { Reply } from "../model";
import { Suspense } from "react";
import { Editor } from "./LazyEditor";
import {
  Copy,
  Ellipsis,
  SendHorizontal,
  WrapText,
  Braces,
  Search,
} from "lucide-react";
export function ResponsePanel({
  answer,
  active,
  view,
  show,
  editor,
  raw,
  toggle,
  soft,
  find,
  notify,
  formatted,
}: {
  answer: Reply | undefined;
  active: string;
  view: string;
  show: (value: string) => void;
  editor: EditorOptions;
  raw: boolean;
  toggle: (v: boolean) => void;
  soft: (v: boolean) => void;
  find: () => void;
  notify: (value: string) => void;
  formatted: string;
}) {
  const content =
    view === "Body"
      ? formatted
      : (answer?.headers.map((h) => h.join(": ")).join("\n") ?? "");
  const controls = [
    { icon: Braces, label: raw ? "Raw" : "Pretty", run: () => toggle(!raw) },
    { icon: Search, label: "Find (Ctrl F)", run: find },
    {
      icon: WrapText,
      label: "Word wrap",
      run: () => soft(!editor.wrap),
      pressed: editor.wrap,
    },
    {
      icon: Copy,
      label: "Copy",
      run: () =>
        navigator.clipboard.writeText(content).then(
          () => notify("Copied"),
          () => notify("Clipboard unavailable"),
        ),
    },
  ];
  return (
    <section className="response">
      <nav className="response-bar" aria-label="Response">
        {["Body", "Headers"].map((x) => (
          <button
            key={x}
            className={view === x ? "active" : ""}
            aria-pressed={view === x}
            onClick={() => show(x)}
          >
            {x === "Body" ? "Response" : x}
          </button>
        ))}
        {answer && (
          <>
            <div className="response-tools">
              {controls.map(({ icon: Icon, label, run, pressed }) => (
                <button
                  key={label}
                  title={label}
                  aria-label={label}
                  aria-pressed={pressed}
                  onClick={run}
                >
                  <Icon />
                  {Icon === Braces && <span>{label}</span>}
                </button>
              ))}
            </div>
            <Menu.Root>
              <Menu.Trigger
                className="response-more"
                aria-label="Response actions"
              >
                <Ellipsis />
              </Menu.Trigger>
              <Menu.Portal container={overlays}>
                <Menu.Positioner sideOffset={5} className="z-50">
                  <Menu.Popup className="action-menu response-menu">
                    {controls.map(({ icon: Icon, label, run, pressed }) => (
                      <Menu.Item key={label} onClick={run}>
                        <Icon />
                        {label}
                        {pressed && " ✓"}
                      </Menu.Item>
                    ))}
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
            {answer === demo ? (
              <small className="response-sample" title="Send to load live data">
                Sample
              </small>
            ) : (
              <div className="response-stats">
                <span
                  data-long={answer.reason.length > 12 || undefined}
                  data-status-family={Math.floor(answer.status / 100)}
                  title={answer.status + " " + answer.reason}
                >
                  {answer.status} {answer.reason}
                </span>
                <span>{answer.ms} ms</span>
                <span>{(answer.size / 1024).toFixed(2)} KB</span>
              </div>
            )}
          </>
        )}
      </nav>
      {answer ? (
        <Suspense fallback={null}>
          <Editor key={active + view} options={editor} value={content} />
        </Suspense>
      ) : (
        <div className="empty-response">
          <SendHorizontal /> <b>Ready to send</b>
          <span>
            Press <kbd>Ctrl</kbd> + <kbd>Enter</kbd> to send this request
          </span>
        </div>
      )}
    </section>
  );
}
