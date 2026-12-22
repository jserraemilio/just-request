import type { Reply } from "../model";
import { Suspense } from "react";
import { Editor } from "./LazyEditor";
import {
  Copy,
  Clock3,
  HardDrive,
  WrapText,
  Braces,
  Search,
} from "lucide-react";
export function ResponsePanel({
  answer,
  active,
  view,
  show,
  light,
  wrap,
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
  light: boolean;
  wrap: boolean;
  raw: boolean;
  toggle: (v: boolean) => void;
  soft: (v: boolean) => void;
  find: () => void;
  notify: (value: string) => void;
  formatted: string;
}) {
  return (
    <section className="response">
      <div className="metrics">
        Response
        {answer && (
          <>
            <em className={answer.status >= 400 ? "DELETE" : "GET"}>
              {answer.status} {answer.reason}
            </em>
            <Clock3 />
            {answer.ms} ms
            <HardDrive />
            {(answer.size / 1024).toFixed(2)} KB
          </>
        )}
      </div>
      {answer ? (
        <>
          <nav>
            {["Body", "Headers"].map((x) => (
              <button
                key={x}
                className={view === x ? "active" : ""}
                onClick={() => show(x)}
              >
                {x}
              </button>
            ))}
            <div className="flex-1" />
            <button onClick={() => toggle(!raw)}>
              <Braces />
              {raw ? "Raw" : "Pretty"}
            </button>
            <button title="Find (Ctrl F)" onClick={find}>
              <Search />
            </button>
            <button title="Word wrap" onClick={() => soft(!wrap)}>
              <WrapText />
            </button>
            <button
              title="Copy"
              onClick={() =>
                navigator.clipboard
                  .writeText(
                    view === "Body"
                      ? formatted
                      : answer.headers.map((h) => h.join(": ")).join("\n"),
                  )
                  .then(
                    () => notify("Copied"),
                    () => notify("Clipboard unavailable"),
                  )
              }
            >
              <Copy />
            </button>
          </nav>
          <Suspense fallback="Loading editor…">
            <Editor
              key={active + view}
              light={light}
              wrap={wrap}
              value={
                view === "Body"
                  ? formatted
                  : answer.headers.map((h) => h.join(": ")).join("\n")
              }
            />
          </Suspense>
        </>
      ) : (
        <div className="m-auto opacity-60">
          Send a request with Ctrl + Enter
        </div>
      )}
    </section>
  );
}
